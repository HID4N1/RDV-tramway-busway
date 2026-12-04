from django.urls import path

from .views import (AvailabilityView, ExceptionDetail, ExceptionList, ScheduleActivation,
                    ScheduleDetail, ScheduleList, SettingsView)

urlpatterns = [
    path("booking-settings/", SettingsView.as_view(), name="booking-settings"),
    path("schedules/", ScheduleList.as_view(), name="schedule-list"),
    path("schedules/<int:pk>/", ScheduleDetail.as_view(), name="schedule-detail"),
    path("schedules/<int:pk>/activation/", ScheduleActivation.as_view(), name="schedule-activation"),
    path("schedule-exceptions/", ExceptionList.as_view(), name="schedule-exception-list"),
    path("schedule-exceptions/<int:pk>/", ExceptionDetail.as_view(), name="schedule-exception-detail"),
    path("availability/", AvailabilityView.as_view(), name="availability"),
]
