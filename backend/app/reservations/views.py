import hashlib
import json
from datetime import date

from django.db.models import Q
from django.http import FileResponse, Http404
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from app.places.models import MeetingPoint
from app.scheduling.services import booking_dates
from app.scheduling.views import date_filter, id_filter
from app.user.views import IsAccountAdmin, IsClient, reject_extra_fields
from .models import Reservation
from .serializers import (AdminReservationDetailSerializer, AdminReservationListSerializer,
                          BookingSerializer, ReservationDetailSerializer, ReservationListSerializer)
from .services import available_dates, available_slots, booking_payload_hash, create_reservation


class Pagination(PageNumberPagination):
    page_size = 20


def reservation_queryset():
    return Reservation.objects.select_related("client", "meeting_point", "meeting_point__location", "timeslot").order_by("-created_at", "-id")


class ReservationAvailability(APIView):
    permission_classes = [IsAuthenticated, IsClient]

    def get(self, request):
        point_id = id_filter(request.query_params, "meeting_point")
        appointment_type = request.query_params.get("appointment_type")
        if appointment_type not in Reservation.Type.values:
            raise ValidationError({"appointment_type": ["invalid_appointment_type"]})
        if appointment_type == Reservation.Type.CARD_DELIVERY:
            raise ValidationError({"appointment_type": ["card_delivery_readiness_unavailable"]})
        point = MeetingPoint.objects.select_related("location").filter(pk=point_id, is_active=True,
                                                                       location__is_active=True).first()
        if point is None:
            raise ValidationError({"meeting_point": ["selection_unavailable"]})
        day = date_filter(request.query_params, "date")
        if day is None:
            first, last = booking_dates()
            return Response({"meeting_point": point.pk, "appointment_type": appointment_type,
                             "first_bookable_date": first, "last_bookable_date": last,
                             "dates": available_dates(point, appointment_type, request.user)})
        first, last = booking_dates()
        if not first <= day <= last:
            raise ValidationError({"date": ["date_outside_booking_window"]})
        return Response({"meeting_point": point.pk, "appointment_type": appointment_type,
                         "date": day, "slots": available_slots(point, day, appointment_type, request.user)})


class ClientReservationList(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsClient]
    pagination_class = Pagination
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return reservation_queryset().filter(client=self.request.user).defer("personal_information", "request_image")

    def get_serializer_class(self):
        return ReservationListSerializer

    def create(self, request, *args, **kwargs):
        reject_extra_fields(request.data, BookingSerializer().fields)
        key = request.headers.get("Idempotency-Key", "")
        if not key or len(key) > 128 or not key.isascii() or any(ord(c) < 33 or ord(c) > 126 for c in key):
            raise ValidationError({"idempotency_key": ["required_printable_ascii_max_128"]})
        data = {field: request.data.get(field) for field in request.data}
        if isinstance(data.get("personal_information"), str):
            try:
                data["personal_information"] = json.loads(data["personal_information"])
            except (ValueError, TypeError):
                raise ValidationError({"personal_information": ["invalid_json"]}) from None
        serializer = BookingSerializer(data=data, context={"client": request.user})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        image = data.get("request_image")
        image_hash = hashlib.sha256(image.read()).hexdigest() if image else None
        if image:
            image.seek(0)
        payload_hash = booking_payload_hash(data, image_hash)
        reservation, created = create_reservation(request.user, data, key, payload_hash)
        return Response(ReservationDetailSerializer(reservation).data, status=201 if created else 200)


class ClientReservationDetail(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsClient]
    serializer_class = ReservationDetailSerializer
    http_method_names = ["get", "head", "options"]

    def get_queryset(self):
        return reservation_queryset().filter(client=self.request.user)


class AdminReservationList(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    serializer_class = AdminReservationListSerializer
    pagination_class = Pagination

    def get_queryset(self):
        params = self.request.query_params
        queryset = reservation_queryset().defer("request_image")
        day = date_filter(params, "date")
        start = date_filter(params, "date_from")
        end = date_filter(params, "date_until")
        if start and end and start > end:
            raise ValidationError({"date_until": ["invalid_date_range"]})
        if day:
            queryset = queryset.filter(appointment_date=day)
        if start:
            queryset = queryset.filter(appointment_date__gte=start)
        if end:
            queryset = queryset.filter(appointment_date__lte=end)
        for key, field in (("location", "meeting_point__location_id"), ("meeting_point", "meeting_point_id")):
            value = id_filter(params, key)
            if value:
                queryset = queryset.filter(**{field: value})
        for key, choices in (("appointment_type", Reservation.Type.values), ("status", Reservation.Status.values),
                             ("booking_source", Reservation.Source.values)):
            value = params.get(key)
            if value:
                if value not in choices:
                    raise ValidationError({key: ["invalid_filter_value"]})
                queryset = queryset.filter(**{key: value})
        assignment = params.get("assignment")
        if assignment:
            if assignment not in ("UNASSIGNED", "ASSIGNED"):
                raise ValidationError({"assignment": ["invalid_filter_value"]})
            if assignment == "ASSIGNED":
                queryset = queryset.none()
        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(reference__icontains=search) | Q(client__email__icontains=search) |
                                       Q(client__phone__icontains=search))
        return queryset


class AdminReservationDetail(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    serializer_class = AdminReservationDetailSerializer
    queryset = reservation_queryset().select_related("processed_by", "original_collection")
    http_method_names = ["get", "head", "options"]


class ReservationImage(APIView):
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "head", "options"]

    def get(self, request, pk):
        is_admin = request.user.is_superuser or request.user.role == request.user.Role.ADMIN
        if request.path.startswith("/api/v1/admin/") and not is_admin:
            raise Http404
        reservation = Reservation.objects.filter(pk=pk).first()
        if reservation is None or not reservation.request_image or (not is_admin and reservation.client_id != request.user.pk):
            raise Http404
        if not is_admin and request.user.role != request.user.Role.CLIENT:
            raise Http404
        try:
            image = reservation.request_image.open("rb")
        except FileNotFoundError:
            raise Http404 from None
        response = FileResponse(image, content_type="image/jpeg" if image.name.lower().endswith((".jpg", ".jpeg")) else "image/png")
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response
