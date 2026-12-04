from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth.models import Group
from django.test import RequestFactory, override_settings
from rest_framework.test import APITestCase, APIClient

from .models import Agent, AuthEmailDelivery, AuthSession, Client, CustomUser


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class AgentTests(APITestCase):
    password = "Initial-Strong-Pass-932!"
    replacement = "Replacement-Strong-Pass-824!"
    base = "/api/v1/auth/agents/"

    def setUp(self):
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

    def test_admin_sections_and_permissions(self):
        self.assertTrue(self.admin.is_staff)
        self.assertTrue(self.admin.groups.filter(name="RDV Account Administrators").exists())
        self.client.credentials()
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get("/admin/").status_code, 200)
        self.assertEqual(self.client.get("/admin/user/agent/").status_code, 200)
        self.assertEqual(self.client.get("/admin/auth/group/").status_code, 403)
        request = RequestFactory().get("/admin/")
        request.user = self.admin
        for model, role in ((CustomUser, None), (Agent, CustomUser.Role.AGENT), (Client, CustomUser.Role.CLIENT)):
            model_admin = admin.site._registry[model]
            self.assertTrue(model_admin.has_module_permission(request))
            self.assertFalse(model_admin.has_delete_permission(request))
            queryset = model_admin.get_queryset(request)
            self.assertEqual(set(queryset.values_list("role", flat=True)),
                             set(CustomUser.objects.values_list("role", flat=True)) if role is None else
                             set(CustomUser.objects.filter(role=role).values_list("role", flat=True)))
        user_admin = admin.site._registry[CustomUser]
        form = user_admin.get_form(request)
        self.assertNotIn((CustomUser.Role.ADMIN, "Admin"), form.base_fields["role"].choices)
        superuser = CustomUser.objects.create_superuser(
            email="root@example.com", phone="0655555555", password=self.password,
            first_name="Root", last_name="User")
        self.assertNotIn(superuser, user_admin.get_queryset(request))
        self.assertFalse(user_admin.has_change_permission(request, superuser))

    def test_admin_agent_and_client_creation_forms(self):
        request = RequestFactory().get("/admin/")
        request.user = self.admin
        for model, email, phone, extra, expected_role in (
            (Agent, "newagent@example.com", "0666666666", {}, CustomUser.Role.AGENT),
            (Client, "newclient@example.com", "0677777777", {"category": CustomUser.Category.STUDENT}, CustomUser.Role.CLIENT),
        ):
            form_class = admin.site._registry[model].get_form(request)
            incomplete = form_class(data={"email": email, "phone": phone,
                                          "first_name": "New", "last_name": "Person", **extra})
            self.assertFalse(incomplete.is_valid())
            form = form_class(data={"email": email, "phone": phone, "first_name": "New",
                                    "last_name": "Person", "is_active": "on",
                                    "password1": self.password, "password2": self.password, **extra})
            self.assertTrue(form.is_valid(), form.errors)
            user = form.save()
            self.assertEqual(user.role, expected_role)
            self.assertFalse(user.is_superuser or user.is_staff)
            if expected_role == CustomUser.Role.AGENT:
                self.assertTrue(user.email_verified)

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
