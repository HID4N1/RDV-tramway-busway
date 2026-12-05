from django.contrib import admin
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import RequestFactory, TestCase
from rest_framework.test import APITestCase

from app.user.models import CustomUser
from app.places.models import Location, MeetingPoint


class ModelTests(TestCase):
    def setUp(self):
        self.location = Location.objects.create(name="Central", address="Main street")

    def point(self, **changes):
        values = dict(location=self.location, name="Gate", address="Station entrance",
                      latitude=90, longitude=-180)
        values.update(changes)
        return MeetingPoint(**values)

    def test_relationship_and_unique_name_per_location(self):
        first = self.point()
        first.full_clean()
        first.save()
        self.assertEqual(list(self.location.meeting_points.all()), [first])
        with self.assertRaises(ValidationError):
            self.point(name=" Gate ").full_clean()
        other = Location.objects.create(name="South", address="South street")
        self.point(location=other).full_clean()
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.point().save()

    def test_required_text_and_trimming(self):
        location = Location(name="  East  ", address="  East road  ")
        location.full_clean()
        self.assertEqual((location.name, location.address), ("East", "East road"))
        for field in ("name", "address"):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                Location(**{field: "   ", "address" if field == "name" else "name": "Valid"}).full_clean()
            with self.subTest(field=field), self.assertRaises(ValidationError):
                self.point(**{field: "   "}).full_clean()
        point = self.point(name=" Gate ", address=" Entrance ")
        point.full_clean()
        self.assertEqual((point.name, point.address), ("Gate", "Entrance"))

    def test_coordinate_boundaries_and_invalid_values(self):
        for latitude, longitude in ((-90, -180), (90, 180), (0, 0)):
            self.point(latitude=latitude, longitude=longitude).full_clean()
        for field, value in (("latitude", -90.1), ("latitude", 90.1),
                             ("longitude", -180.1), ("longitude", 180.1),
                             ("latitude", float("nan")), ("longitude", float("inf")),
                             ("latitude", float("-inf"))):
            with self.subTest(field=field, value=value), self.assertRaises(ValidationError):
                self.point(**{field: value}).full_clean()


class APITests(APITestCase):
    locations = "/api/v1/locations/"
    points = "/api/v1/meeting-points/"

    def setUp(self):
        self.admin_user = self.user("admin", CustomUser.Role.ADMIN, "0611111111")
        self.client_user = self.user("client", CustomUser.Role.CLIENT, "0622222222")
        self.agent_user = self.user("agent", CustomUser.Role.AGENT, "0633333333")
        self.supervisor_user = self.user("supervisor", CustomUser.Role.SUPERVISOR, "0644444444")
        self.location = Location.objects.create(name="Central", address="Main street")
        self.point = MeetingPoint.objects.create(location=self.location, name="Gate", address="North entrance",
                                                 latitude=33.5, longitude=-7.5)

    def user(self, name, role, phone):
        return CustomUser.objects.create_user(email=f"{name}@example.com", phone=phone,
                                              password="Strong-pass-123!", first_name=name,
                                              last_name="User", role=role,
                                              category=CustomUser.Category.STUDENT if role == CustomUser.Role.CLIENT else None,
                                              email_verified=True)

    def as_user(self, user):
        self.client.force_authenticate(user=user)

    def test_authentication_roles_and_delete_rejection(self):
        self.assertEqual(self.client.get(self.locations).status_code, 401)
        self.assertEqual(self.client.post(self.locations, {"name": "A", "address": "B"}).status_code, 401)
        for user in (self.client_user, self.agent_user):
            self.as_user(user)
            self.assertEqual(self.client.get(self.locations).status_code, 200)
            self.assertEqual(self.client.get(self.points).status_code, 200)
            self.assertEqual(self.client.post(self.locations, {"name": "A", "address": "B"}).status_code, 403)
            self.assertEqual(self.client.patch(f"{self.points}{self.point.pk}/", {"name": "Changed"}).status_code, 403)
            self.assertEqual(self.client.patch(f"{self.locations}{self.location.pk}/activation/", {"is_active": False}).status_code, 403)
        self.as_user(self.supervisor_user)
        self.assertEqual(self.client.get(self.locations).status_code, 403)
        self.as_user(self.admin_user)
        self.assertEqual(self.client.delete(f"{self.locations}{self.location.pk}/").status_code, 405)
        self.assertEqual(self.client.delete(f"{self.points}{self.point.pk}/").status_code, 405)

    def test_admin_crud_activation_and_relationship_representation(self):
        self.as_user(self.admin_user)
        location = self.client.post(self.locations, {"name": "  East ", "address": " East road "}, format="json")
        self.assertEqual(location.status_code, 201, location.data)
        self.assertEqual(location.data["name"], "East")
        self.assertEqual(self.client.get(f"{self.locations}{location.data['id']}/").status_code, 200)
        point = self.client.post(self.points, {"location": location.data["id"], "name": "  Entrance  ",
                                                  "address": "  Road  ", "latitude": -90, "longitude": 180}, format="json")
        self.assertEqual(point.status_code, 201, point.data)
        self.assertEqual(point.data["location_name"], "East")
        url = f"{self.points}{point.data['id']}/"
        self.assertEqual(self.client.get(url).data["location"], location.data["id"])
        self.assertEqual(self.client.patch(url, {"name": "Exit"}, format="json").status_code, 200)
        self.assertEqual(self.client.put(url, {"location": self.location.pk, "name": "Exit", "address": "Other",
                                              "latitude": 0, "longitude": 0}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(f"{self.locations}{location.data['id']}/activation/",
                                           {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(f"{self.points}{point.data['id']}/activation/",
                                           {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.client.get(f"{self.points}{point.data['id']}/").data["is_active"], False)

    def test_api_validation(self):
        self.as_user(self.admin_user)
        for field in ("name", "address"):
            data = {"name": "Valid", "address": "Valid"}
            del data[field]
            self.assertIn(field, self.client.post(self.locations, data, format="json").data)
            data[field] = "   "
            self.assertIn(field, self.client.post(self.locations, data, format="json").data)
        base = {"location": self.location.pk, "name": "New", "address": "Street", "latitude": 0, "longitude": 0}
        for field, value in (("latitude", 91), ("longitude", -181), ("latitude", "NaN"),
                             ("longitude", "Infinity"), ("name", " "), ("address", " ")):
            response = self.client.post(self.points, {**base, field: value}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
            self.assertIn(field, response.data)
        duplicate = self.client.post(self.points, {**base, "name": " Gate "}, format="json")
        self.assertEqual(duplicate.status_code, 400, duplicate.data)
        self.assertIn("name", duplicate.data)
        self.assertEqual(self.client.patch(f"{self.points}{self.point.pk}/", {"latitude": 100}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(f"{self.locations}{self.location.pk}/activation/", {}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(f"{self.locations}{self.location.pk}/activation/", {"is_active": "maybe"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(self.locations, {"name": "A", "address": "B", "role": "admin"}, format="json").status_code, 400)

    def test_cannot_create_meeting_point_at_inactive_location(self):
        self.as_user(self.admin_user)
        inactive = Location.objects.create(name="Closed", address="Closed road", is_active=False)
        response = self.client.post(self.points, {"location": inactive.pk, "name": "Gate", "address": "Road",
                                                  "latitude": 0, "longitude": 0}, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("location", response.data)

    def test_cannot_move_meeting_point_to_inactive_location(self):
        self.as_user(self.admin_user)
        inactive = Location.objects.create(name="Closed", address="Closed road", is_active=False)
        response = self.client.patch(f"{self.points}{self.point.pk}/",
                                     {"location": inactive.pk}, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("location", response.data)
        self.point.refresh_from_db()
        self.assertEqual(self.point.location_id, self.location.pk)

    def test_visibility_and_parent_deactivation(self):
        inactive_location = Location.objects.create(name="Closed", address="Hidden road", is_active=False)
        inactive_parent_point = MeetingPoint.objects.create(location=inactive_location, name="Hidden gate",
                                                             address="Hidden", latitude=0, longitude=0)
        inactive_point = MeetingPoint.objects.create(location=self.location, name="Closed gate",
                                                     address="Closed", latitude=0, longitude=0, is_active=False)
        for user in (self.client_user, self.agent_user):
            self.as_user(user)
            self.assertEqual(self.client.get(self.locations).data["count"], 1)
            self.assertEqual(self.client.get(self.points).data["count"], 1)
            self.assertEqual(self.client.get(self.locations, {"is_active": "false"}).data["count"], 1)
            self.assertEqual(self.client.get(self.points, {"is_active": "false"}).data["count"], 1)
            for url in (f"{self.locations}{inactive_location.pk}/", f"{self.points}{inactive_parent_point.pk}/",
                        f"{self.points}{inactive_point.pk}/"):
                self.assertEqual(self.client.get(url).status_code, 404)
        self.as_user(self.admin_user)
        self.assertEqual(self.client.get(self.locations, {"is_active": "false"}).data["count"], 1)
        self.assertEqual(self.client.get(self.points, {"is_active": "false"}).data["count"], 1)
        self.assertEqual(self.client.patch(f"{self.locations}{self.location.pk}/activation/",
                                           {"is_active": False}, format="json").status_code, 200)
        self.point.refresh_from_db()
        self.assertTrue(self.point.is_active)
        self.as_user(self.client_user)
        self.assertEqual(self.client.get(f"{self.points}{self.point.pk}/").status_code, 404)

    def test_search_filter_and_pagination(self):
        self.as_user(self.admin_user)
        for i in range(25):
            location = Location.objects.create(name=f"Stop {i:02}", address="Loop road")
            MeetingPoint.objects.create(location=location, name=f"Platform {i:02}",
                                        address="Loop entrance", latitude=0, longitude=0)
        first = self.client.get(self.locations)
        second = self.client.get(self.locations, {"page": 2})
        self.assertEqual(first.data["count"], 26)
        self.assertEqual(len(first.data["results"]), 20)
        self.assertEqual(first.data["results"][0]["id"], self.location.pk)
        self.assertEqual(len(second.data["results"]), 6)
        self.assertEqual(self.client.get(self.locations, {"search": "Main street"}).data["count"], 1)
        self.assertEqual(self.client.get(self.points, {"search": "North entrance"}).data["count"], 1)
        filtered = self.client.get(self.points, {"location": self.location.pk})
        self.assertEqual(filtered.data["count"], 1)
        self.assertEqual(filtered.data["results"][0]["location_name"], "Central")
        self.assertEqual(self.client.get(self.points, {"location": "bad"}).status_code, 400)


class DjangoAdminTests(TestCase):
    def test_regular_admin_permissions_and_no_deletion(self):
        user = CustomUser.objects.create_user(email="admin@example.com", phone="0611111111",
                                              password="Strong-pass-123!", first_name="Admin", last_name="User",
                                              role=CustomUser.Role.ADMIN, email_verified=True)
        self.assertTrue(user.is_staff)
        self.assertFalse(user.is_superuser)
        for model in (Location, MeetingPoint):
            request = RequestFactory().get("/admin/")
            request.user = user
            model_admin = admin.site._registry[model]
            self.assertTrue(model_admin.has_view_permission(request))
            self.assertTrue(model_admin.has_add_permission(request))
            self.assertTrue(model_admin.has_change_permission(request))
            self.assertFalse(model_admin.has_delete_permission(request))
            self.assertFalse(user.has_perm(f"places.delete_{model._meta.model_name}"))
        self.assertFalse(user.has_perm("auth.change_group"))
        self.client.force_login(user)
        self.assertEqual(self.client.get("/admin/places/location/").status_code, 200)
        self.assertEqual(self.client.get("/admin/places/meetingpoint/").status_code, 200)
