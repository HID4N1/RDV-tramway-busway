from django.urls import path

from .views import AvailabilityView, BlockedDateDetail, BlockedDateList, SettingsView, TimeslotDetail, TimeslotList

urlpatterns = [
    path("booking-settings/", SettingsView.as_view(), name="booking-settings"),
    path("timeslots/", TimeslotList.as_view(), name="timeslot-list"),
    path("timeslots/<int:pk>/", TimeslotDetail.as_view(), name="timeslot-detail"),
    path("blocked-dates/", BlockedDateList.as_view(), name="blocked-date-list"),
    path("blocked-dates/<int:pk>/", BlockedDateDetail.as_view(), name="blocked-date-detail"),
    path("availability/", AvailabilityView.as_view(), name="availability"),
]
