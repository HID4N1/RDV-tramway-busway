from datetime import date, timedelta
from io import BytesIO
import json

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from app.places.models import Location, MeetingPoint
from app.scheduling.models import BlockedDate, BookingSettings, Timeslot
from app.scheduling.services import booking_dates
from app.user.models import CustomUser
from app.reservations.models import Reservation
from app.reservations.services import renewal_eligible


class ReservationAPITests(TestCase):
    def setUp(self):
        self.user = CustomUser.objects.create_user(email="client@example.com", phone="0612345678",
            password="Strong-Pass-932!", first_name="Sara", last_name="Client",
            category=CustomUser.Category.STUDENT, email_verified=True)
        self.other = CustomUser.objects.create_user(email="other@example.com", phone="0612345679",
            password="Strong-Pass-932!", first_name="Other", last_name="Client",
            category=CustomUser.Category.STUDENT, email_verified=True)
        self.admin = CustomUser.objects.create_user(email="admin@example.com", phone="0612345680",
            password="Strong-Pass-932!", role=CustomUser.Role.ADMIN, email_verified=True)
        self.location = Location.objects.create(name="Central", address="Central")
        self.point = MeetingPoint.objects.create(location=self.location, name="Desk", address="Desk",
                                                   latitude=33.5, longitude=-7.5)
        self.slot = Timeslot.objects.create(start_time="10:00", end_time="11:00")
        self.day = booking_dates()[0]
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def payload(self, kind="RENEWAL", day=None):
        return {"personal_information": {"first_name": "Sara", "last_name": "Client",
                "email": self.user.email, "phone": self.user.phone, "category": "student"},
                "appointment_type": kind, "meeting_point": self.point.pk,
                "appointment_date": str(day or self.day), "timeslot": self.slot.pk}

    def book(self, payload=None, key="a"):
        return self.api.post("/api/v1/reservations/", payload or self.payload(), format="json",
                             HTTP_IDEMPOTENCY_KEY=key)

    def test_auth_ownership_admin_and_snapshot(self):
        anonymous = APIClient().get("/api/v1/reservations/")
        self.assertEqual(anonymous.status_code, 401)
        booked = self.book()
        self.assertEqual(booked.status_code, 201, booked.data)
        reservation = Reservation.objects.get()
        self.user.first_name = "Changed"
        self.user.save()
        detail = self.api.get(f"/api/v1/reservations/{reservation.pk}/")
        self.assertEqual(detail.data["personal_information"]["first_name"], "Sara")
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get(f"/api/v1/reservations/{reservation.pk}/").status_code, 404)
        self.assertEqual(self.api.get("/api/v1/admin/reservations/").status_code, 403)
        self.api.force_authenticate(self.admin)
        admin_list = self.api.get("/api/v1/admin/reservations/?assignment=UNASSIGNED")
        self.assertEqual(admin_list.data["count"], 1)
        row = admin_list.data["results"][0]
        self.assertEqual((row["client_name"], row["location_name"], row["meeting_point_name"]),
                         ("Sara Client", "Central", "Desk"))
        self.assertEqual(str(row["timeslot_start"]), "10:00:00")
        admin_detail = self.api.get(f"/api/v1/admin/reservations/{reservation.pk}/")
        self.assertEqual(admin_detail.status_code, 200)
        self.assertEqual(admin_detail.data["personal_information"]["first_name"], "Sara")
        self.assertEqual(admin_detail.data["processed_by_name"], None)
        self.assertEqual(self.api.get("/api/v1/admin/reservations/?assignment=ASSIGNED").data["count"], 0)

    def test_monthly_limit_cancelled_and_other_types(self):
        self.assertEqual(self.book().status_code, 201)
        next_day = self.day + timedelta(days=1)
        self.assertEqual(self.book(self.payload(day=next_day), "b").data["appointment_date"], ["monthly_renewal_limit"])
        self.assertEqual(self.book(self.payload("DOCUMENT_COLLECTION", next_day), "c").status_code, 201)
        first = Reservation.objects.get(appointment_type="RENEWAL")
        first.status = "CANCELLED"
        first.cancellation_reason = "NO_SHOW"
        first.save()
        self.assertEqual(self.book(self.payload(day=next_day), "d").status_code, 409)  # client already has a booking in the shared slot
        third_day = next_day + timedelta(days=1)
        self.assertEqual(self.book(self.payload(day=third_day), "e").status_code, 201)
        first.status = "BOOKED"
        with self.assertRaises(ValidationError):
            first.save()

    def test_admin_combined_filters_and_detail_permissions(self):
        self.assertEqual(self.book().status_code, 201)
        reservation = Reservation.objects.get()
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get(f"/api/v1/admin/reservations/{reservation.pk}/").status_code, 403)
        self.api.force_authenticate(self.admin)
        query = (f"?search={self.user.email}&date_from={self.day}&date_until={self.day}"
                 f"&location={self.location.pk}&meeting_point={self.point.pk}"
                 "&appointment_type=RENEWAL&status=BOOKED&assignment=UNASSIGNED&booking_source=PLATFORM")
        self.assertEqual(self.api.get("/api/v1/admin/reservations/" + query).data["count"], 1)
        self.assertEqual(self.api.get("/api/v1/admin/reservations/" + query + "&page=2").status_code, 404)
        self.assertEqual(self.api.get("/api/v1/admin/reservations/" + query.replace(
            f"meeting_point={self.point.pk}", "meeting_point=999999")).data["count"], 0)

    def test_capacity_and_idempotency(self):
        settings = BookingSettings.current()
        settings.max_reservations = 1
        settings.save()
        first = self.book()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(self.book().status_code, 200)
        self.assertEqual(Reservation.objects.count(), 1)
        different = self.book(self.payload("DOCUMENT_COLLECTION"))
        self.assertEqual(different.status_code, 409)
        self.assertEqual(different.data["detail"], ["idempotency_key_reused"])
        self.api.force_authenticate(self.other)
        payload = self.payload()
        payload["personal_information"]["email"] = self.other.email
        self.assertEqual(self.book(payload, "other").data["timeslot"], ["capacity_exhausted"])

    def test_inactive_and_blocked_and_delivery(self):
        BlockedDate.objects.create(date=self.day)
        self.assertEqual(self.book().data["appointment_date"], ["selection_unavailable"])
        BlockedDate.objects.all().delete()
        self.point.is_active = False
        self.point.save()
        self.assertEqual(self.book().status_code, 400)
        self.point.is_active = True
        self.point.save()
        self.assertEqual(self.book(self.payload("CARD_DELIVERY")).data["original_collection"], ["required_for_card_delivery"])

    def test_availability_and_invalid_image(self):
        url = f"/api/v1/reservations/availability/?meeting_point={self.point.pk}&appointment_type=RENEWAL"
        self.assertIn(self.day, self.api.get(url).data["dates"])
        self.assertEqual(self.api.get(url + f"&date={self.day}").data["slots"][0]["remaining_capacity"], 80)
        payload = self.payload()
        payload["request_image"] = SimpleUploadedFile("fake.png", b"not an image", content_type="image/png")
        payload["personal_information"] = json.dumps(payload["personal_information"])
        self.assertEqual(self.api.post("/api/v1/reservations/", payload, format="multipart",
                                       HTTP_IDEMPOTENCY_KEY="bad").data["request_image"], ["invalid_image"])

    def test_image_private(self):
        image = Image.new("RGB", (2, 2))
        stream = BytesIO()
        image.save(stream, format="PNG")
        payload = self.payload()
        payload["request_image"] = SimpleUploadedFile("image.png", stream.getvalue(), content_type="image/png")
        payload["personal_information"] = json.dumps(payload["personal_information"])
        response = self.api.post("/api/v1/reservations/", payload, format="multipart", HTTP_IDEMPOTENCY_KEY="image")
        self.assertEqual(response.status_code, 201, response.data)
        reservation = Reservation.objects.get()
        self.assertEqual(self.api.get(f"/api/v1/reservations/{reservation.pk}/image/").status_code, 200)
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get(f"/api/v1/reservations/{reservation.pk}/image/").status_code, 404)
        self.assertEqual(self.api.get(f"/api/v1/admin/reservations/{reservation.pk}/image/").status_code, 404)
        self.api.force_authenticate(self.admin)
        admin_image = self.api.get(f"/api/v1/admin/reservations/{reservation.pk}/image/")
        self.assertEqual(admin_image.status_code, 200)
        self.assertEqual(admin_image["Cache-Control"], "private, no-store")
        reservation.request_image.delete(save=False)

    def test_calendar_month_and_year_boundary(self):
        original = Reservation.objects.create(
            client=self.user, personal_information={"email": self.user.email},
            appointment_type="RENEWAL", meeting_point=self.point,
            appointment_date=date(2027, 1, 1), timeslot=self.slot)
        self.assertFalse(renewal_eligible(self.user, date(2027, 1, 31)))
        self.assertTrue(renewal_eligible(self.user, date(2027, 2, 1)))
        self.assertTrue(renewal_eligible(self.user, date(2026, 12, 31)))
        original.status = "COMPLETED"
        original.save()
        self.assertFalse(renewal_eligible(self.user, date(2027, 1, 31)))

    def test_owned_collection_still_requires_trusted_readiness(self):
        collection = self.book(self.payload("DOCUMENT_COLLECTION"), "collection")
        self.assertEqual(collection.status_code, 201)
        delivery = self.payload("CARD_DELIVERY", self.day + timedelta(days=1))
        delivery["original_collection"] = collection.data["id"]
        self.assertEqual(self.book(delivery, "delivery").data["appointment_type"],
                         ["card_delivery_readiness_unavailable"])
        self.api.force_authenticate(self.other)
        delivery["personal_information"]["email"] = self.other.email
        self.assertEqual(self.book(delivery, "not-owned").data["original_collection"],
                         ["ineligible_collection"])


from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.db import close_old_connections
from django.test import TransactionTestCase


class ReservationConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.users = [CustomUser.objects.create_user(email=f"race{i}@example.com", phone=f"06123456{i:02d}",
            password="Strong-Pass-932!", first_name="Race", last_name="Client",
            category=CustomUser.Category.STUDENT, email_verified=True) for i in range(2)]
        location = Location.objects.create(name="Race", address="Race")
        self.point = MeetingPoint.objects.create(location=location, name="Desk", address="Desk", latitude=33.5, longitude=-7.5)
        self.slots = [Timeslot.objects.create(start_time="10:00", end_time="11:00"),
                      Timeslot.objects.create(start_time="11:00", end_time="12:00")]
        self.day = booking_dates()[0]
        settings = BookingSettings.current()
        settings.max_reservations = 1
        settings.save()

    def submit_pair(self, users, slots):
        barrier = Barrier(2)

        def submit(index):
            close_old_connections()
            user = users[index]
            api = APIClient()
            api.force_authenticate(user)
            payload = {"personal_information": {"first_name": "Race", "last_name": "Client",
                       "email": user.email, "phone": user.phone, "category": "student"},
                       "appointment_type": "RENEWAL", "meeting_point": self.point.pk,
                       "appointment_date": self.day.isoformat(), "timeslot": slots[index].pk}
            barrier.wait()
            try:
                return api.post("/api/v1/reservations/", payload, format="json",
                                HTTP_IDEMPOTENCY_KEY=f"race-{index}").status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(submit, range(2)))

    def test_competing_for_last_capacity(self):
        result = self.submit_pair(self.users, [self.slots[0], self.slots[0]])
        self.assertEqual(sorted(result), [201, 409])
        self.assertEqual(Reservation.objects.count(), 1)

    def test_competing_for_same_month(self):
        result = self.submit_pair([self.users[0], self.users[0]], self.slots)
        self.assertEqual(sorted(result), [201, 409])
        self.assertEqual(Reservation.objects.count(), 1)
