from datetime import timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from app.places.models import MeetingPoint
from .models import BlockedDate, BookingSettings, Timeslot

CASABLANCA = ZoneInfo("Africa/Casablanca")


def booking_dates(now=None, settings=None):
    """Return the first and last eligible local dates, inclusive."""
    local_now = (now or timezone.now()).astimezone(CASABLANCA)
    settings = settings or BookingSettings.current()
    first = local_now.date() + timedelta(days=2 if local_now.time().replace(tzinfo=None) >= settings.next_day_cutoff_time else 1)
    last = local_now.date() + timedelta(days=settings.booking_horizon_days)
    return first, last


def effective_occurrence(slot, point, day, now=None, settings=None, blocked_dates=None):
    """Use this eligibility check again when a reservation creation endpoint is added."""
    settings = settings or BookingSettings.current()
    first, last = booking_dates(now, settings)
    if not first <= day <= last or not slot.is_active or not point.is_active or not point.location.is_active:
        return None
    blocked = day in blocked_dates if blocked_dates is not None else BlockedDate.objects.filter(date=day).exists()
    if blocked:
        return None
    return {
        "reference": f"{slot.pk}:{point.pk}:{day.isoformat()}", "date": day,
        "start_time": slot.start_time, "end_time": slot.end_time,
        "capacity": settings.max_reservations, "timeslot": slot.pk,
        "meeting_point": point.pk, "location": point.location_id,
    }


def list_availability(start, end, points=None, slots=None, now=None, settings=None):
    settings = settings or BookingSettings.current()
    points = points if points is not None else MeetingPoint.objects.all()
    slots = slots if slots is not None else Timeslot.objects.all()
    points = list(points.filter(is_active=True, location__is_active=True).select_related("location"))
    slots = list(slots.filter(is_active=True))
    blocked = set(BlockedDate.objects.filter(date__gte=start, date__lte=end).values_list("date", flat=True))
    result = []
    day = start
    while day <= end:
        for point in points:
            for slot in slots:
                occurrence = effective_occurrence(slot, point, day, now, settings, blocked)
                if occurrence:
                    result.append(occurrence)
        day += timedelta(days=1)
    return sorted(result, key=lambda item: (item["date"], item["start_time"], item["location"], item["meeting_point"], item["timeslot"]))
