from django.db.models import Q
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from app.user.models import CustomUser
from app.user.views import IsAccountAdmin, reject_extra_fields
from .models import Location, MeetingPoint
from .serializers import LocationSerializer, MeetingPointSerializer


def is_admin(user):
    return user.is_active and (user.is_superuser or user.role == CustomUser.Role.ADMIN)


class PlacesPermission(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return is_admin(user) or user.role in (CustomUser.Role.CLIENT, CustomUser.Role.AGENT)
        return is_admin(user)


class PlacesPagination(PageNumberPagination):
    page_size = 20


def active_filter(request):
    value = request.query_params.get("is_active")
    if value is None or not is_admin(request.user):
        return None
    if value.lower() not in ("true", "false"):
        raise ValidationError({"is_active": "Use true or false."})
    return value.lower() == "true"


class PlacesListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, PlacesPermission]
    pagination_class = PlacesPagination
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        reject_extra_fields(request.data, self.serializer_class.Meta.fields)
        return super().create(request, *args, **kwargs)


class PlacesDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, PlacesPermission]
    http_method_names = ["get", "put", "patch", "head", "options"]

    def update(self, request, *args, **kwargs):
        reject_extra_fields(request.data, self.serializer_class.Meta.fields)
        return super().update(request, *args, **kwargs)


class LocationQuerysetMixin:
    serializer_class = LocationSerializer

    def get_queryset(self):
        queryset = Location.objects.all().order_by("id")
        if not is_admin(self.request.user):
            queryset = queryset.filter(is_active=True)
        active = active_filter(self.request)
        if active is not None:
            queryset = queryset.filter(is_active=active)
        if self.request.method == "GET" and isinstance(self, PlacesListCreateView):
            search = self.request.query_params.get("search", "").strip()
            if search:
                queryset = queryset.filter(Q(name__icontains=search) | Q(address__icontains=search))
        return queryset


class MeetingPointQuerysetMixin:
    serializer_class = MeetingPointSerializer

    def get_queryset(self):
        queryset = MeetingPoint.objects.select_related("location").order_by("id")
        if not is_admin(self.request.user):
            queryset = queryset.filter(is_active=True, location__is_active=True)
        active = active_filter(self.request)
        if active is not None:
            queryset = queryset.filter(is_active=active)
        if self.request.method == "GET" and isinstance(self, PlacesListCreateView):
            search = self.request.query_params.get("search", "").strip()
            if search:
                queryset = queryset.filter(Q(name__icontains=search) | Q(address__icontains=search))
            location = self.request.query_params.get("location")
            if location is not None:
                if not location.isdecimal():
                    raise ValidationError({"location": "Use a location ID."})
                queryset = queryset.filter(location_id=int(location))
        return queryset


class LocationListCreateView(LocationQuerysetMixin, PlacesListCreateView):
    pass


class LocationDetailView(LocationQuerysetMixin, PlacesDetailView):
    pass


class MeetingPointListCreateView(MeetingPointQuerysetMixin, PlacesListCreateView):
    pass


class MeetingPointDetailView(MeetingPointQuerysetMixin, PlacesDetailView):
    pass


class ActivationView(APIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    model = None
    response_serializer = None

    def patch(self, request, pk):
        reject_extra_fields(request.data, ("is_active",))
        if type(request.data.get("is_active")) is not bool:
            raise ValidationError({"is_active": "A boolean is required."})
        obj = generics.get_object_or_404(self.model.objects.all(), pk=pk)
        obj.is_active = request.data["is_active"]
        obj.save(update_fields=["is_active", "updated_at"])
        if isinstance(obj, MeetingPoint):
            obj = self.model.objects.select_related("location").get(pk=obj.pk)
        return Response(self.response_serializer(obj).data)


class LocationActivationView(ActivationView):
    model = Location
    response_serializer = LocationSerializer


class MeetingPointActivationView(ActivationView):
    model = MeetingPoint
    response_serializer = MeetingPointSerializer
