from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from app.user.models import CustomUser
from app.user.views import reject_extra_fields
from .models import BookingSettings, Schedule, ScheduleException, check_overlaps
from .serializers import BookingSettingsSerializer, ScheduleSerializer, ScheduleExceptionSerializer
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


class ScheduleQueryset:
    serializer_class = ScheduleSerializer

    def get_queryset(self):
        queryset = Schedule.objects.select_related("meeting_point__location").order_by("id")
        for name, field in (("meeting_point", "meeting_point_id"), ("location", "meeting_point__location_id")):
            value = id_filter(self.request.query_params, name)
            if value:
                queryset = queryset.filter(**{field: value})
        active = self.request.query_params.get("is_active")
        if active is not None:
            if active.lower() not in ("true", "false"):
                raise ValidationError({"is_active": "Use true or false."})
            queryset = queryset.filter(is_active=active.lower() == "true")
        return queryset


class ScheduleList(ScheduleQueryset, ManagedList):
    pass


class ScheduleDetail(ScheduleQueryset, ManagedDetail):
    pass


class ScheduleActivation(APIView):
    permission_classes = [IsAuthenticated, ManagementPermission]

    def patch(self, request, pk):
        reject_extra_fields(request.data, ("is_active",))
        if type(request.data.get("is_active")) is not bool:
            raise ValidationError({"is_active": "A boolean is required."})
        schedule = generics.get_object_or_404(Schedule.objects.all(), pk=pk)
        schedule.is_active = request.data["is_active"]
        try:
            schedule.full_clean()
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict) from exc
        schedule.save(update_fields=["is_active", "updated_at"])
        return Response(ScheduleSerializer(schedule).data)


class ExceptionQueryset:
    serializer_class = ScheduleExceptionSerializer

    def get_queryset(self):
        queryset = ScheduleException.objects.select_related("schedule__meeting_point__location").order_by("date", "id")
        schedule = id_filter(self.request.query_params, "schedule")
        if schedule:
            queryset = queryset.filter(schedule_id=schedule)
        day = date_filter(self.request.query_params, "date")
        start = date_filter(self.request.query_params, "date_from")
        end = date_filter(self.request.query_params, "date_until")
        if start and end and start > end:
            raise ValidationError({"date_until": "Must not precede date_from."})
        if day:
            queryset = queryset.filter(date=day)
        if start:
            queryset = queryset.filter(date__gte=start)
        if end:
            queryset = queryset.filter(date__lte=end)
        return queryset


class ExceptionList(ExceptionQueryset, ManagedList):
    pass


class ExceptionDetail(ExceptionQueryset, ManagedDetail):
    http_method_names = ["get", "put", "patch", "delete", "head", "options"]

    def delete(self, request, *args, **kwargs):
        exception = self.get_object()
        try:
            check_overlaps(exception.schedule, removed_exception=exception)
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict) from exc
        exception.delete()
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
        queryset = Schedule.objects.filter(is_active=True, meeting_point__is_active=True,
                                            meeting_point__location__is_active=True)
        location = id_filter(request.query_params, "location")
        point = id_filter(request.query_params, "meeting_point")
        if location:
            queryset = queryset.filter(meeting_point__location_id=location)
        if point:
            queryset = queryset.filter(meeting_point_id=point)
        return Response(list_availability(start, end, queryset=queryset))
