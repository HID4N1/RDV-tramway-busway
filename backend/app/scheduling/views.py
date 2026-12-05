from datetime import date

from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from app.places.models import MeetingPoint
from app.user.models import CustomUser
from app.user.views import reject_extra_fields
from .models import BlockedDate, BookingSettings, Timeslot
from .serializers import BlockedDateSerializer, BookingSettingsSerializer, TimeslotSerializer
from .services import booking_dates, list_availability


def is_admin(user):
    return user.is_authenticated and user.is_active and (user.is_superuser or user.role == CustomUser.Role.ADMIN)


class ManagementPermission(BasePermission):
    def has_permission(self, request, view):
        return is_admin(request.user)


class AvailabilityPermission(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.is_active and (is_admin(user) or user.role in (CustomUser.Role.CLIENT, CustomUser.Role.AGENT))


class Pagination(PageNumberPagination):
    page_size = 20


def id_filter(params, name):
    value = params.get(name)
    if value is not None:
        if not value.isdecimal() or int(value) < 1:
            raise ValidationError({name: "Use a positive ID."})
        return int(value)
    return None


def date_filter(params, name):
    value = params.get(name)
    if value is None:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationError({name: "Use YYYY-MM-DD."}) from exc


class SettingsView(APIView):
    permission_classes = [IsAuthenticated, ManagementPermission]

    def get(self, request):
        return Response(BookingSettingsSerializer(BookingSettings.current()).data)

    def patch(self, request):
        reject_extra_fields(request.data, BookingSettingsSerializer.Meta.fields)
        record = BookingSettings.current()
        serializer = BookingSettingsSerializer(record, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def put(self, request):
        reject_extra_fields(request.data, BookingSettingsSerializer.Meta.fields)
        record = BookingSettings.current()
        serializer = BookingSettingsSerializer(record, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ManagedList(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, ManagementPermission]
    pagination_class = Pagination
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        reject_extra_fields(request.data, self.serializer_class.Meta.fields)
        return super().create(request, *args, **kwargs)


class ManagedDetail(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, ManagementPermission]
    http_method_names = ["get", "put", "patch", "head", "options"]

    def update(self, request, *args, **kwargs):
        reject_extra_fields(request.data, self.serializer_class.Meta.fields)
        return super().update(request, *args, **kwargs)


class TimeslotList(ManagedList):
    serializer_class = TimeslotSerializer
    queryset = Timeslot.objects.all()


class TimeslotDetail(ManagedDetail):
    serializer_class = TimeslotSerializer
    queryset = Timeslot.objects.all()


class BlockedDateList(ManagedList):
    serializer_class = BlockedDateSerializer
    queryset = BlockedDate.objects.all()

    def get_queryset(self):
        queryset = super().get_queryset()
        start = date_filter(self.request.query_params, "date_from")
        end = date_filter(self.request.query_params, "date_until")
        if start and end and start > end:
            raise ValidationError({"date_until": "Must not precede date_from."})
        if start:
            queryset = queryset.filter(date__gte=start)
        if end:
            queryset = queryset.filter(date__lte=end)
        return queryset


class BlockedDateDetail(ManagedDetail):
    serializer_class = BlockedDateSerializer
    queryset = BlockedDate.objects.all()
    http_method_names = ["get", "put", "patch", "delete", "head", "options"]

    def delete(self, request, *args, **kwargs):
        self.get_object().delete()
        return Response(status=204)


class AvailabilityView(APIView):
    permission_classes = [IsAuthenticated, AvailabilityPermission]

    def get(self, request):
        first, last = booking_dates()
        if first > last and not any(key in request.query_params for key in ("date", "date_from", "date_until")):
            return Response([])
        day = date_filter(request.query_params, "date")
        start = date_filter(request.query_params, "date_from") or day or first
        end = date_filter(request.query_params, "date_until") or day or last
        if start > end or start < first or end > last:
            raise ValidationError({"date": f"Requested dates must be within {first} and {last}."})
        points = MeetingPoint.objects.all()
        location = id_filter(request.query_params, "location")
        point = id_filter(request.query_params, "meeting_point")
        if location:
            points = points.filter(location_id=location)
        if point:
            points = points.filter(pk=point)
        return Response(list_availability(start, end, points=points))
