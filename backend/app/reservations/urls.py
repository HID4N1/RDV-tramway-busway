from django.urls import path
from .views import AdminReservationDetail, AdminReservationList, ClientReservationDetail, ClientReservationList, ReservationAvailability, ReservationImage

urlpatterns = [
    path("reservations/availability/", ReservationAvailability.as_view()),
    path("reservations/", ClientReservationList.as_view()),
    path("reservations/<int:pk>/", ClientReservationDetail.as_view()),
    path("reservations/<int:pk>/image/", ReservationImage.as_view()),
    path("admin/reservations/", AdminReservationList.as_view()),
    path("admin/reservations/<int:pk>/", AdminReservationDetail.as_view()),
    path("admin/reservations/<int:pk>/image/", ReservationImage.as_view()),
]
