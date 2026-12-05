from unittest.mock import patch

from django.test import override_settings
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase
from app.places.models import Location

from ..models import AuthEmailDelivery, AuthSession, CustomUser


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class AgentTests(APITestCase):
    password = "Initial-Strong-Pass-932!"
    replacement = "Replacement-Strong-Pass-824!"
    base = "/api/v1/auth/agents/"

    def setUp(self):
        cache.clear()
        self.admin = CustomUser.objects.create_user(
            email="admin@example.com", phone="0611111111", password=self.password,
            first_name="Admin", last_name="User", role=CustomUser.Role.ADMIN,
            email_verified=True,
        )
        self.client_user = CustomUser.objects.create_user(
            email="client@example.com", phone="0622222222", password=self.password,
            first_name="Client", last_name="User", role=CustomUser.Role.CLIENT,
            category=CustomUser.Category.STUDENT, email_verified=True,
        )
        self.agent_data = {"first_name": "Agent", "last_name": "One", "email": "Agent@Example.com",
                           "phone": "0633333333", "password": self.password}

    def login(self, email, password=None):
        return self.client.post("/api/v1/auth/login/", {
            "identifier": email, "password": password or self.password}, format="json")

    def authorize(self, user):
        response = self.login(user.email)
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {response.data["access"]}')
        return response.data["access"]

    def create_agent(self):
        self.authorize(self.admin)
        with patch("app.user.views.enqueue_auth_email") as queue:
            response = self.client.post(self.base, self.agent_data, format="json")
            queue.assert_not_called()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(AuthEmailDelivery.objects.count(), 0)
        return CustomUser.objects.get(pk=response.data["id"])

    def test_agent_list_query_count_with_related_locations(self):
        locations = [Location.objects.create(name=f"Stop {i}", address="Road") for i in range(20)]
        for i in range(20):
            agent = CustomUser.objects.create_user(
                email=f"agent{i}@example.com", phone=f"06{i + 10000000:08d}", password=None,
                first_name="Agent", last_name=str(i), role=CustomUser.Role.AGENT,
                email_verified=True,
            )
            agent.locations.add(locations[i])
        self.client.force_authenticate(user=self.admin)
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get(self.base)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 20)
        self.assertEqual(len(queries), 3)
        self.assertTrue(all(len(row["locations"]) == 1 for row in response.data["results"]))

    def test_create_login_and_recovery_restrictions(self):
        agent = self.create_agent()
        self.assertEqual(agent.role, CustomUser.Role.AGENT)
        self.assertTrue(agent.email_verified)
        self.assertFalse(agent.is_staff)
        login = self.login(agent.email)
        self.assertEqual(login.status_code, 200, login.data)
        self.assertEqual(login.data["user"]["role"], "agent")
        self.assertEqual(self.client.post("/api/v1/auth/forgot-password/", {"email": agent.email}).status_code, 200)
        self.assertEqual(AuthEmailDelivery.objects.count(), 0)
        self.assertEqual(self.client.post("/api/v1/auth/register/", {
            **self.agent_data, "category": "student", "role": "agent"}, format="json").status_code, 400)

    def test_validation_and_privileged_fields(self):
        self.authorize(self.admin)
        for field in ("first_name", "last_name", "email", "phone", "password"):
            response = self.client.post(self.base, {k: v for k, v in self.agent_data.items() if k != field}, format="json")
            self.assertEqual(response.status_code, 400, (field, response.data))
        self.assertEqual(self.client.post(self.base, {**self.agent_data, "password": "weak"}, format="json").status_code, 400)
        for field, value in (("role", "admin"), ("is_superuser", True), ("groups", [1]),
                             ("email_verified", False), ("verification_code_hash", "x")):
            response = self.client.post(self.base, {**self.agent_data, field: value}, format="json")
            self.assertEqual(response.status_code, 400, (field, response.data))
        agent = self.create_agent()
        response = self.client.post(self.base, {**self.agent_data, "email": "AGENT@example.COM", "phone": "0644444444"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)
        self.assertEqual(agent.email, "agent@example.com")

    def test_list_update_scope_and_authorization(self):
        self.assertEqual(self.client.get(self.base).status_code, 401)
        self.authorize(self.client_user)
        self.assertEqual(self.client.get(self.base).status_code, 403)
        agent = self.create_agent()
        response = self.client.get(self.base, {"search": "agent@example", "is_active": "true"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], agent.pk)
        self.assertEqual(self.client.get(self.base + str(self.client_user.pk) + "/").status_code, 404)
        self.assertEqual(self.client.patch(self.base + str(self.admin.pk) + "/", {"first_name": "X"}, format="json").status_code, 404)
        url = self.base + str(agent.pk) + "/"
        self.assertEqual(self.client.patch(url, {"last_name": "Two"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(url, {"role": "admin"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"password": self.replacement}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 405)

    def test_deactivation_and_password_reset_revoke_tokens(self):
        agent = self.create_agent()
        old = self.login(agent.email).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 200)
        self.authorize(self.admin)
        activation = self.base + str(agent.pk) + "/activation/"
        self.assertEqual(self.client.patch(activation, {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.login(agent.email).status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)
        self.authorize(self.admin)
        self.assertEqual(self.client.patch(activation, {"is_active": True}, format="json").status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)
        fresh = self.login(agent.email).data["access"]
        self.authorize(self.admin)
        with patch("app.user.views.enqueue_auth_email") as queue:
            response = self.client.post(self.base + str(agent.pk) + "/password/", {"password": self.replacement}, format="json")
            queue.assert_not_called()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.login(agent.email).status_code, 401)
        self.assertFalse(AuthSession.objects.filter(user=agent).exists())
        self.assertEqual(self.login(agent.email, self.replacement).status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fresh}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)



    def test_role_change_removes_staff_permissions_and_sessions(self):
        token = self.authorize(self.admin)
        self.admin.role = CustomUser.Role.CLIENT
        self.admin.category = CustomUser.Category.STUDENT
        self.admin.save(update_fields=["role", "category"])
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.is_staff)
        self.assertFalse(self.admin.groups.filter(name="RDV Account Administrators").exists())
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get(self.base).status_code, 401)

    def test_location_assignments_and_responses(self):
        first = Location.objects.create(name="Central", address="A")
        second = Location.objects.create(name="South", address="B")
        self.authorize(self.admin)
        response = self.client.post(self.base, {**self.agent_data, "location_ids": [first.pk, second.pk, first.pk]}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        agent = CustomUser.objects.get(pk=response.data["id"])
        self.assertEqual(set(agent.locations.values_list("id", flat=True)), {first.pk, second.pk})
        self.assertEqual(response.data["locations"], [
            {"id": first.pk, "name": "Central", "is_active": True},
            {"id": second.pk, "name": "South", "is_active": True},
        ])
        other = self.client.post(self.base, {**self.agent_data, "email": "other@example.com", "phone": "0644444444",
                                             "location_ids": [first.pk]}, format="json")
        self.assertEqual(other.status_code, 201, other.data)
        self.assertEqual(first.agents.filter(role=CustomUser.Role.AGENT).count(), 2)
        unassigned = self.client.post(self.base, {**self.agent_data, "email": "free@example.com", "phone": "0655555555"}, format="json")
        self.assertEqual(unassigned.status_code, 201, unassigned.data)
        self.assertEqual(unassigned.data["locations"], [])
        url = f"{self.base}{agent.pk}/"
        self.assertEqual(len(self.client.get(url).data["locations"]), 2)
        self.assertEqual(len(self.client.get(self.base, {"location_id": first.pk}).data["results"]), 2)
        self.assertEqual(self.client.get(self.base, {"assigned": "true"}).data["count"], 2)
        self.assertEqual(self.client.get(self.base, {"assigned": "false"}).data["count"], 1)
        self.assertEqual(self.client.get(self.base, {"assigned": "true", "location_id": first.pk}).data["count"], 2)
        self.assertEqual(self.client.put(url, {"location_ids": [second.pk]}, format="json").status_code, 200)
        self.assertEqual(list(agent.locations.values_list("id", flat=True)), [second.pk])
        self.assertEqual(self.client.patch(url, {"last_name": "Updated"}, format="json").status_code, 200)
        self.assertEqual(list(agent.locations.values_list("id", flat=True)), [second.pk])
        self.assertEqual(self.client.patch(url, {"location_ids": []}, format="json").status_code, 200)
        self.assertFalse(agent.locations.exists())

    def test_inactive_and_invalid_assignments_do_not_partially_write(self):
        active = Location.objects.create(name="Active", address="A")
        inactive = Location.objects.create(name="Inactive", address="B", is_active=False)
        agent = self.create_agent()
        url = f"{self.base}{agent.pk}/"
        for ids in ([active.pk, 999999], [active.pk, inactive.pk]):
            response = self.client.patch(url, {"first_name": "Changed", "location_ids": ids}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
            agent.refresh_from_db()
            self.assertEqual(agent.first_name, "Agent")
            self.assertFalse(agent.locations.exists())
        self.assertEqual(self.client.post(self.base, {**self.agent_data, "email": "invalid@example.com",
                                                      "phone": "0644444444", "location_ids": [inactive.pk]}, format="json").status_code, 400)
        self.assertFalse(CustomUser.objects.filter(email="invalid@example.com").exists())
        self.assertEqual(self.client.patch(url, {"location_ids": [active.pk]}, format="json").status_code, 200)
        active.is_active = False
        active.save(update_fields=["is_active"])
        self.assertEqual(agent.locations.count(), 1)
        self.assertEqual(self.client.get(url).data["locations"][0]["is_active"], False)
        self.assertEqual(self.client.patch(url, {"location_ids": [active.pk]}, format="json").status_code, 400)
        self.assertEqual(agent.locations.count(), 1)

    def test_only_admins_assign_and_role_change_clears(self):
        location = Location.objects.create(name="Central", address="A")
        agent = self.create_agent()
        url = f"{self.base}{agent.pk}/"
        self.authorize(self.client_user)
        self.assertEqual(self.client.patch(url, {"location_ids": [location.pk]}, format="json").status_code, 403)
        self.assertEqual(self.client.post(self.base, {**self.agent_data, "location_ids": [location.pk]}, format="json").status_code, 403)
        self.authorize(self.admin)
        self.assertEqual(self.client.patch(f"{self.base}{self.client_user.pk}/", {"location_ids": [location.pk]}, format="json").status_code, 404)
        agent.locations.add(location)
        self.assertEqual(self.login(agent.email).data["user"]["locations"][0]["id"], location.pk)
        self.client.credentials()
        self.authorize(agent)
        self.assertEqual(self.client.get("/api/v1/auth/session/").data["user"]["locations"][0]["name"], "Central")
        agent.role = CustomUser.Role.CLIENT
        agent.category = CustomUser.Category.STUDENT
        agent.save(update_fields=["role", "category"])
        self.assertFalse(agent.locations.exists())
