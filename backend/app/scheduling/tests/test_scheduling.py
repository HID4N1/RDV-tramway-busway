from datetime import datetime, time, timedelta, timezone as utc_timezone
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APITestCase

from app.places.models import Location, MeetingPoint
from app.scheduling.models import BlockedDate, BookingSettings, Timeslot
from app.scheduling.services import booking_dates, effective_occurrence, list_availability
from app.user.models import CustomUser


class SchedulingTests(TestCase):
    def setUp(self):
        self.location = Location.objects.create(name="Central", address="Main")
        self.point = MeetingPoint.objects.create(location=self.location, name="Gate", address="Main", latitude=33, longitude=-7)
        self.second = MeetingPoint.objects.create(location=self.location, name="Other", address="Main", latitude=33, longitude=-7)
        self.day = datetime.now(ZoneInfo("Africa/Casablanca")).date() + timedelta(days=3)
        self.slot = Timeslot.objects.create(start_time=time(10), end_time=time(12))

    def test_horizon_and_cutoff_and_capacity(self):
        settings = BookingSettings.current()
        self.assertEqual((settings.booking_horizon_days, settings.next_day_cutoff_time, settings.max_reservations), (14, time(20), 80))
        settings.booking_horizon_days = 3
        settings.max_reservations = 2
        settings.save()
        now = datetime(2026, 7, 1, 18, 59, tzinfo=utc_timezone.utc)
        self.assertEqual(booking_dates(now, settings)[0], datetime(2026, 7, 2).date())
        self.assertEqual(booking_dates(now + timedelta(minutes=1), settings)[0], datetime(2026, 7, 3).date())
        settings.max_reservations = 0
        with self.assertRaises(ValidationError):
            settings.save()

    def test_shared_daily_availability_and_global_blocks(self):
        result = list_availability(self.day, self.day + timedelta(days=1))
        self.assertEqual(len(result), 4)
        self.assertEqual(len({item["reference"] for item in result}), 4)
        BlockedDate.objects.create(date=self.day, reason="Holiday")
        self.assertEqual(len(list_availability(self.day, self.day + timedelta(days=1))), 2)
        self.assertIsNone(effective_occurrence(self.slot, self.point, self.day))
        self.slot.is_active = False; self.slot.save()
        self.assertEqual(list_availability(self.day + timedelta(days=1), self.day + timedelta(days=1)), [])
        self.slot.is_active = True; self.slot.save()
        self.point.is_active = False; self.point.save()
        self.assertEqual(len(list_availability(self.day + timedelta(days=1), self.day + timedelta(days=1))), 1)
        self.location.is_active = False; self.location.save()
        self.assertEqual(list_availability(self.day + timedelta(days=1), self.day + timedelta(days=1)), [])

    def test_timeslot_validation(self):
        with self.assertRaises(ValidationError):
            Timeslot(start_time=time(12), end_time=time(10)).full_clean()
        with self.assertRaises(ValidationError):
            Timeslot(start_time=time(10), end_time=time(12)).full_clean()


class SchedulingAPITests(APITestCase):
    def setUp(self):
        self.admin = self.user("admin", CustomUser.Role.ADMIN, "0611111111")
        self.client_user = self.user("client", CustomUser.Role.CLIENT, "0622222222")
        self.location = Location.objects.create(name="Central", address="Main")
        self.point = MeetingPoint.objects.create(location=self.location, name="Gate", address="Main", latitude=33, longitude=-7)
        self.day = datetime.now(ZoneInfo("Africa/Casablanca")).date() + timedelta(days=3)

    def user(self, name, role, phone):
        return CustomUser.objects.create_user(email=f"{name}@example.com", phone=phone,
            password="Strong-pass-123!", first_name=name, last_name="User", role=role,
            category=CustomUser.Category.STUDENT if role == CustomUser.Role.CLIENT else None, email_verified=True)

    def test_admin_writes_and_availability(self):
        self.client.force_authenticate(user=self.client_user)
        self.assertEqual(self.client.post("/api/v1/timeslots/", {"start_time": "10:00", "end_time": "12:00"}, format="json").status_code, 403)
        self.assertEqual(self.client.post("/api/v1/blocked-dates/", {"date": str(self.day)}, format="json").status_code, 403)
        self.assertEqual(self.client.patch("/api/v1/booking-settings/", {"max_reservations": 2}, format="json").status_code, 403)
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.post("/api/v1/timeslots/", {"start_time": "12:00", "end_time": "10:00"}, format="json").status_code, 400)
        response = self.client.post("/api/v1/timeslots/", {"start_time": "10:00", "end_time": "12:00"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        slot_id = response.data["id"]
        self.assertEqual(self.client.post("/api/v1/timeslots/", {"start_time": "10:00", "end_time": "12:00"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/v1/booking-settings/", {"max_reservations": 0}, format="json").status_code, 400)
        settings = self.client.patch("/api/v1/booking-settings/", {"max_reservations": 2}, format="json")
        self.assertEqual((settings.data["max_reservations"], settings.data["booking_horizon_days"]), (2, 14))
        self.client.force_authenticate(user=self.client_user)
        availability = self.client.get("/api/v1/availability/", {"date": str(self.day)}).data
        self.assertEqual((len(availability), availability[0]["capacity"]), (1, 2))
        self.client.force_authenticate(user=self.admin)
        response = self.client.post("/api/v1/blocked-dates/", {"date": str(self.day), "reason": "Holiday"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.client.get("/api/v1/availability/", {"date": str(self.day)}).data, [])
        self.assertEqual(self.client.delete(f'/api/v1/blocked-dates/{response.data["id"]}/').status_code, 204)
        self.assertEqual(len(self.client.get("/api/v1/availability/", {"date": str(self.day)}).data), 1)
        self.assertEqual(self.client.patch(f"/api/v1/timeslots/{slot_id}/", {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/availability/", {"date": str(self.day)}).data, [])
        self.assertEqual(self.client.delete(f"/api/v1/timeslots/{slot_id}/").status_code, 405)
