import hashlib
import json
from datetime import timedelta

from django.db import IntegrityError, OperationalError, transaction
from django.db.models import Count, F
from rest_framework.exceptions import APIException, ValidationError

from app.places.models import MeetingPoint
from app.scheduling.models import BlockedDate, BookingSettings, Timeslot
from app.scheduling.services import booking_dates, effective_occurrence
from .models import Reservation, ReservationIdempotency


class BookingConflict(APIException):
    status_code = 409
    default_code = "booking_conflict"
    default_detail = "Booking conflicts with another reservation."


def error(code, field="detail", status=400):
    if status == 409:
        exc = BookingConflict({field: [code]})
    else:
        exc = ValidationError({field: [code]})
    raise exc


def renewal_eligible(client, day):
    start = day.replace(day=1)
    end = (start.replace(year=start.year + 1, month=1) if start.month == 12 else
           start.replace(month=start.month + 1))
    return not Reservation.objects.filter(client=client, appointment_type=Reservation.Type.RENEWAL,
                                          appointment_date__gte=start, appointment_date__lt=end,
                                          status__in=[Reservation.Status.BOOKED, Reservation.Status.COMPLETED]).exists()


def capacity_counts(point_ids, start, end):
    rows = Reservation.objects.filter(meeting_point_id__in=point_ids, appointment_date__gte=start,
                                      appointment_date__lte=end, status__in=["BOOKED", "COMPLETED"])
    return {(row["meeting_point_id"], row["appointment_date"], row["timeslot_id"]): row["total"]
            for row in rows.values("meeting_point_id", "appointment_date", "timeslot_id").annotate(total=Count("id"))}


def available_dates(point, appointment_type, client, now=None):
    settings = BookingSettings.current()
    first, last = booking_dates(now, settings)
    if first > last or not point.is_active or not point.location.is_active:
        return []
    slots = list(Timeslot.objects.filter(is_active=True))
    blocked = set(BlockedDate.objects.filter(date__range=(first, last)).values_list("date", flat=True))
    counts = capacity_counts([point.pk], first, last)
    dates = []
    eligible_months = {}
    day = first
    while day <= last:
        month = (day.year, day.month)
        if month not in eligible_months:
            eligible_months[month] = appointment_type != Reservation.Type.RENEWAL or renewal_eligible(client, day)
        if day not in blocked and eligible_months[month]:
            if any(counts.get((point.pk, day, slot.pk), 0) < settings.max_reservations for slot in slots):
                dates.append(day)
        day += timedelta(days=1)
    return dates


def available_slots(point, day, appointment_type, client, now=None):
    settings = BookingSettings.current()
    blocked = set(BlockedDate.objects.filter(date=day).values_list("date", flat=True))
    eligible = appointment_type != Reservation.Type.RENEWAL or renewal_eligible(client, day)
    slots = list(Timeslot.objects.filter(is_active=True))
    counts = capacity_counts([point.pk], day, day)
    result = []
    for slot in slots:
        occurrence = effective_occurrence(slot, point, day, now, settings, blocked)
        if occurrence:
            remaining = max(0, settings.max_reservations - counts.get((point.pk, day, slot.pk), 0))
            result.append({"timeslot": slot.pk, "start_time": slot.start_time, "end_time": slot.end_time,
                           "capacity": settings.max_reservations, "remaining_capacity": remaining,
                           "client_eligible": eligible, "bookable": bool(eligible and remaining)})
    return result


def booking_payload_hash(data, image_hash=None):
    content = {key: value.pk if hasattr(value, "pk") else value.isoformat() if hasattr(value, "isoformat") else value
               for key, value in data.items() if key != "request_image"}
    content["request_image_sha256"] = image_hash
    return hashlib.sha256(json.dumps(content, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def create_reservation(client, data, key, payload_hash):
    try:
        BookingSettings.current()
        with transaction.atomic():
            # A write to this existing singleton serializes booking checks on SQLite and PostgreSQL.
            BookingSettings.objects.filter(pk=1).update(updated_at=F("updated_at"))
            previous = ReservationIdempotency.objects.select_related("reservation").filter(client=client, key=key).first()
            if previous:
                if previous.payload_hash != payload_hash:
                    error("idempotency_key_reused", status=409)
                return previous.reservation, False
            point = MeetingPoint.objects.select_related("location").filter(pk=data["meeting_point"].pk).first()
            slot = Timeslot.objects.filter(pk=data["timeslot"].pk).first()
            if not point or not slot or not effective_occurrence(slot, point, data["appointment_date"]):
                error("selection_unavailable", "appointment_date")
            if data["appointment_type"] == Reservation.Type.RENEWAL and not renewal_eligible(client, data["appointment_date"]):
                error("monthly_renewal_limit", "appointment_date", 409)
            if data["appointment_type"] == Reservation.Type.CARD_DELIVERY:
                error("card_delivery_readiness_unavailable", "appointment_type")
            if Reservation.objects.filter(client=client, appointment_date=data["appointment_date"],
                                          timeslot=slot, status__in=["BOOKED", "COMPLETED"]).exists():
                error("duplicate_client_slot", "timeslot", 409)
            count = Reservation.objects.filter(meeting_point=point, appointment_date=data["appointment_date"],
                                               timeslot=slot, status__in=["BOOKED", "COMPLETED"]).count()
            if count >= BookingSettings.current().max_reservations:
                error("capacity_exhausted", "timeslot", 409)
            snapshot = data.pop("personal_information")
            reservation = Reservation.objects.create(
                client=client, personal_information=snapshot, **data)
            ReservationIdempotency.objects.create(client=client, key=key, payload_hash=payload_hash,
                                                  reservation=reservation)
            return reservation, True
    except IntegrityError:
        error("booking_conflict", status=409)
    except OperationalError:
        error("booking_busy_retry", status=409)
