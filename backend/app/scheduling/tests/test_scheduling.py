from datetime import datetime, time, timedelta, timezone as utc_timezone
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APITestCase

from app.places.models import Location, MeetingPoint
from app.user.models import CustomUser
from app.scheduling.models import BookingSettings, Schedule, ScheduleException
from app.scheduling.services import booking_dates, effective_occurrence, list_availability


class SchedulingTests(TestCase):
    def setUp(self):
        self.location = Location.objects.create(name="Central", address="Main")
        self.point = MeetingPoint.objects.create(location=self.location, name="Gate", address="Main", latitude=33, longitude=-7)
        self.today = datetime.now(ZoneInfo("Africa/Casablanca")).date()
        self.monday = self.today + timedelta(days=(7 - self.today.weekday()) % 7 + 7)

    def schedule(self, **changes):
        values = dict(meeting_point=self.point, weekdays=[0], start_time=time(10), end_time=time(12),
                      capacity=80, valid_from=self.today, valid_until=None)
        values.update(changes)
        obj = Schedule(**values)
        obj.full_clean()
        obj.save()
        return obj

    def test_defaults_singleton_and_horizon(self):
        settings = BookingSettings.current()
        self.assertEqual((settings.booking_horizon_days, settings.next_day_cutoff_time), (14, time(20)))
        self.assertEqual(BookingSettings.current().pk, settings.pk)
        with self.assertRaises(ValidationError):
            BookingSettings(pk=2).save()
        with self.assertRaises(ValidationError):
            settings.delete()
        with self.assertRaises(ValidationError):
            BookingSettings(booking_horizon_days=0).full_clean()
        settings.booking_horizon_days = 3
        settings.save()
        now = datetime(2026, 12, 4, 10, tzinfo=ZoneInfo("Africa/Casablanca"))
        self.assertEqual(booking_dates(now, settings), (now.date() + timedelta(days=1), now.date() + timedelta(days=3)))

    def test_cutoff_and_local_date(self):
        settings = BookingSettings.current()
        before = datetime(2026, 7, 1, 18, 59, tzinfo=utc_timezone.utc)  # 19:59 in Morocco
        at = before + timedelta(minutes=1)
        self.assertEqual(booking_dates(before, settings)[0], datetime(2026, 7, 2).date())
        self.assertEqual(booking_dates(at, settings)[0], datetime(2026, 7, 3).date())
        local_next_day = datetime(2026, 7, 1, 23, 30, tzinfo=utc_timezone.utc)
        self.assertEqual(booking_dates(local_next_day, settings)[0], datetime(2026, 7, 3).date())

    def test_recurrence_multiple_windows_and_exceptions(self):
        first = self.schedule()
        second = self.schedule(start_time=time(12), end_time=time(14))
        self.assertEqual(len(list_availability(self.monday, self.monday)), 2)
        closed = ScheduleException(schedule=first, date=self.monday, is_closed=True)
        closed.full_clean(); closed.save()
        self.assertEqual(len(list_availability(self.monday, self.monday)), 1)
        closed.is_closed = False
        closed.start_time_override = time(9)
        closed.capacity_override = 40
        closed.full_clean(); closed.save()
        self.assertEqual(effective_occurrence(first, self.monday)["capacity"], 40)
        extra = self.monday + timedelta(days=1)
        exception = ScheduleException(schedule=first, date=extra)
        exception.full_clean(); exception.save()
        self.assertIsNotNone(effective_occurrence(first, extra))
        second.is_active = False; second.save()
        self.assertIsNone(effective_occurrence(second, self.monday))
        self.point.is_active = False; self.point.save()
        self.assertIsNone(effective_occurrence(first, self.monday))
        self.point.is_active = True; self.point.save()
        self.location.is_active = False; self.location.save()
        self.assertIsNone(effective_occurrence(first, self.monday))

    def test_validation_and_overlap(self):
        first = self.schedule()
        for changes in (dict(weekdays=[]), dict(weekdays=[0, 0]), dict(weekdays=[7]),
                        dict(start_time=time(16)), dict(capacity=0),
                        dict(valid_until=self.today - timedelta(days=1))):
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                values = dict(meeting_point=self.point, weekdays=[1], start_time=time(14), end_time=time(16),
                              capacity=5, valid_from=self.today)
                values.update(changes)
                Schedule(**values).full_clean()
        with self.assertRaises(ValidationError):
            self.schedule(start_time=time(11), end_time=time(13))
        adjacent = self.schedule(start_time=time(12), end_time=time(13))
        with self.assertRaises(ValidationError):
            ScheduleException(schedule=adjacent, date=self.monday, start_time_override=time(11)).full_clean()
        with self.assertRaises(ValidationError):
            ScheduleException(schedule=first, date=self.monday, is_closed=True, capacity_override=2).full_clean()
        with self.assertRaises(ValidationError):
            ScheduleException(schedule=first, date=self.today - timedelta(days=1)).full_clean()
        exception = ScheduleException.objects.create(schedule=first, date=self.monday, is_closed=True)
        with self.assertRaises(ValidationError):
            ScheduleException(schedule=first, date=self.monday).full_clean()
        first.valid_from = self.monday + timedelta(days=1)
        with self.assertRaises(ValidationError):
            first.full_clean()

    def test_eligibility_boundaries_and_hidden_recurring_overlap(self):
        schedule = self.schedule(weekdays=list(range(7)), valid_until=self.today + timedelta(days=30))
        settings = BookingSettings.current()
        now = datetime(2026, 12, 4, 19, 59, tzinfo=ZoneInfo("Africa/Casablanca"))
        schedule.valid_from = now.date() - timedelta(days=1)
        schedule.valid_until = now.date() + timedelta(days=30)
        self.assertIsNone(effective_occurrence(schedule, now.date(), now, settings))
        self.assertIsNone(effective_occurrence(schedule, now.date() - timedelta(days=1), now, settings))
        self.assertIsNotNone(effective_occurrence(schedule, now.date() + timedelta(days=1), now, settings))
        self.assertIsNotNone(effective_occurrence(schedule, now.date() + timedelta(days=14), now, settings))
        self.assertIsNone(effective_occurrence(schedule, now.date() + timedelta(days=15), now, settings))
        cutoff = now + timedelta(minutes=1)
        self.assertIsNone(effective_occurrence(schedule, now.date() + timedelta(days=1), cutoff, settings))
        self.assertIsNotNone(effective_occurrence(schedule, now.date() + timedelta(days=2), cutoff, settings))
        # Exceptions in the first week must not conceal a later recurring clash.
        for offset in range(7):
            ScheduleException.objects.create(schedule=schedule, date=schedule.valid_from + timedelta(days=offset), is_closed=True)
        with self.assertRaises(ValidationError):
            self.schedule(weekdays=list(range(7)), start_time=time(11), end_time=time(13),
                          valid_from=schedule.valid_from, valid_until=schedule.valid_until)


class SchedulingAPITests(APITestCase):
    def setUp(self):
        self.admin = self.user("admin", CustomUser.Role.ADMIN, "0611111111")
        self.client_user = self.user("client", CustomUser.Role.CLIENT, "0622222222")
        self.agent = self.user("agent", CustomUser.Role.AGENT, "0633333333")
        self.location = Location.objects.create(name="Central", address="Main")
        self.point = MeetingPoint.objects.create(location=self.location, name="Gate", address="Main", latitude=33, longitude=-7)
        self.today = datetime.now(ZoneInfo("Africa/Casablanca")).date()

    def user(self, name, role, phone):
        return CustomUser.objects.create_user(email=f"{name}@example.com", phone=phone,
            password="Strong-pass-123!", first_name=name, last_name="User", role=role,
            category=CustomUser.Category.STUDENT if role == CustomUser.Role.CLIENT else None, email_verified=True)

    def payload(self):
        return {"meeting_point": self.point.pk, "weekdays": list(range(7)), "start_time": "10:00:00",
                "end_time": "12:00:00", "capacity": 80, "valid_from": self.today.isoformat()}

    def test_permissions_management_and_availability(self):
        self.assertTrue(self.admin.has_perm("scheduling.change_schedule"))
        self.assertTrue(self.admin.has_perm("scheduling.change_bookingsettings"))
        self.assertFalse(self.client_user.has_perm("scheduling.change_schedule"))
        self.assertEqual(self.client.get("/api/v1/availability/").status_code, 401)
        self.client.force_authenticate(user=self.client_user)
        self.assertEqual(self.client.get("/api/v1/booking-settings/").status_code, 403)
        self.assertEqual(self.client.post("/api/v1/schedules/", self.payload(), format="json").status_code, 403)
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.get("/api/v1/booking-settings/").data["booking_horizon_days"], 14)
        response = self.client.post("/api/v1/schedules/", self.payload(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        self.assertEqual(self.client.get("/api/v1/schedules/").data["count"], 1)
        self.assertEqual(self.client.delete(f"/api/v1/schedules/{pk}/").status_code, 405)
        self.client.force_authenticate(user=self.agent)
        self.assertEqual(self.client.get("/api/v1/availability/").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/availability/", {"location": self.location.pk, "date": (self.today + timedelta(days=3)).isoformat()}).status_code, 200)
        self.assertEqual(self.client.get("/api/v1/availability/", {"date": self.today.isoformat()}).status_code, 400)
        self.assertEqual(self.client.get("/api/v1/availability/", {"date_until": (self.today + timedelta(days=15)).isoformat()}).status_code, 400)
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.patch(f"/api/v1/schedules/{pk}/activation/", {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/availability/").data, [])

    def test_exception_api_and_filtered_availability(self):
        self.client.force_authenticate(user=self.admin)
        schedule = self.client.post("/api/v1/schedules/", self.payload(), format="json").data
        day = self.today + timedelta(days=3)
        response = self.client.post("/api/v1/schedule-exceptions/", {
            "schedule": schedule["id"], "date": day.isoformat(), "capacity_override": 25,
            "start_time_override": "09:00:00"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        exception_id = response.data["id"]
        self.assertEqual(self.client.get("/api/v1/schedule-exceptions/", {"schedule": schedule["id"]}).data["count"], 1)
        self.client.force_authenticate(user=self.client_user)
        result = self.client.get("/api/v1/availability/", {"date": day.isoformat(), "meeting_point": self.point.pk}).data
        self.assertEqual((result[0]["capacity"], result[0]["reference"]), (25, f'{schedule["id"]}:{day}'))
        self.assertEqual(self.client.get("/api/v1/availability/", {"date": day.isoformat(), "meeting_point": self.point.pk + 100}).data, [])
        self.assertEqual(self.client.delete(f"/api/v1/schedule-exceptions/{exception_id}/").status_code, 403)
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.delete(f"/api/v1/schedule-exceptions/{exception_id}/").status_code, 204)
        self.assertEqual(self.client.get("/api/v1/availability/", {"date": day.isoformat()}).data[0]["capacity"], 80)

    def test_availability_is_empty_when_cutoff_exhausts_horizon(self):
        self.client.force_authenticate(user=self.admin)
        settings = BookingSettings.current()
        settings.booking_horizon_days = 1
        settings.next_day_cutoff_time = time(0)
        settings.save()
        response = self.client.get("/api/v1/availability/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])
