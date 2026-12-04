from django.urls import path

from .views import (LocationActivationView, LocationDetailView, LocationListCreateView,
                    MeetingPointActivationView, MeetingPointDetailView, MeetingPointListCreateView)

urlpatterns = [
    path("locations/", LocationListCreateView.as_view(), name="location-list"),
    path("locations/<int:pk>/", LocationDetailView.as_view(), name="location-detail"),
    path("locations/<int:pk>/activation/", LocationActivationView.as_view(), name="location-activation"),
    path("meeting-points/", MeetingPointListCreateView.as_view(), name="meeting-point-list"),
    path("meeting-points/<int:pk>/", MeetingPointDetailView.as_view(), name="meeting-point-detail"),
    path("meeting-points/<int:pk>/activation/", MeetingPointActivationView.as_view(), name="meeting-point-activation"),
]
