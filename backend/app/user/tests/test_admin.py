import os
from unittest.mock import patch

from django.contrib import admin
from django.core.cache import cache
from django.core.management import call_command
from django.forms import Select, modelform_factory
from django.test import RequestFactory
from rest_framework.test import APITestCase
from app.places.models import Location

from ..models import Agent, Client, CustomUser


class AdminAccountTests(APITestCase):
    password = "Initial-Strong-Pass-932!"

    def setUp(self):
        cache.clear()

    def login(self, identifier):
        return self.client.post("/api/v1/auth/login/", {
            "identifier": identifier, "password": self.password,
        }, format="json")

    def test_manager_creates_superuser(self):
        user = CustomUser.objects.create_superuser(
            email="ADMIN@EXAMPLE.COM", password=self.password, phone="0712345678",
            first_name="Admin", last_name="User", category=CustomUser.Category.EMPLOYEE,
        )
        self.assertEqual(user.email, "admin@example.com")
        self.assertTrue(user.is_staff and user.is_superuser and user.email_verified)
        self.assertEqual(user.role, CustomUser.Role.ADMIN)
        with self.assertRaises(ValueError):
            CustomUser.objects.create_superuser(
                email="other@example.com", phone="0612345678", is_staff=False
            )

    def test_createsuperuser_command_assigns_application_admin(self):
        with patch.dict(os.environ, {"DJANGO_SUPERUSER_PASSWORD": self.password}):
            call_command(
                "createsuperuser", interactive=False, verbosity=0,
                email="COMMAND@EXAMPLE.COM", phone="0712345678",
                first_name="Command", last_name="Admin",
            )
        user = CustomUser.objects.get(email="command@example.com")
        self.assertEqual(user.role, CustomUser.Role.ADMIN)
        self.assertIsNone(user.category)
        self.assertTrue(user.is_active and user.email_verified and user.is_staff and user.is_superuser)
        self.assertTrue(user.check_password(self.password))

    def test_admin_without_category_and_form_dropdown(self):
        user = CustomUser.objects.create_superuser(
            email="admin@example.com", password=self.password, phone="0712345678",
            first_name="Admin", last_name="User",
        )
        self.assertIsNone(user.category)
        self.assertIsNone(self.login(identifier=user.email).data["user"]["category"])
        form = modelform_factory(CustomUser, fields=["category"])()
        self.assertIsInstance(form.fields["category"].widget, Select)
        self.assertEqual(list(form.fields["category"].choices)[1:], [(1, "Student"), (2, "Employee")])

    def test_admin_role_and_profile_forms(self):
        from ..admin import AccountAdmin

        account_admin = AccountAdmin(CustomUser, admin.site)
        owner = CustomUser.objects.create_superuser(
            email="owner@example.com", phone="0712345678", password=self.password,
            first_name="Owner", last_name="Account",
        )
        staff = CustomUser.objects.create_user(
            email="staff@example.com", phone="0712345679", password=self.password,
            first_name="Staff", last_name="Account", category=CustomUser.Category.STUDENT,
            is_staff=True,
        )
        request = RequestFactory().get("/admin/user/customuser/add/")
        request.user = staff
        self.assertFalse(account_admin.has_add_permission(request))
        self.assertFalse(account_admin.has_change_permission(request))
        request.user = owner
        self.assertTrue(account_admin.has_add_permission(request))
        for role in CustomUser.Role:
            form_class = account_admin.get_form(request, change=False)
            form = form_class(data={
                "email": f"application{role.value}@example.com", "phone": f"061234561{role.value}",
                "first_name": "Application", "last_name": "Account", "role": role,
                "category": 1 if role == CustomUser.Role.CLIENT else "",
                "is_active": "on", "email_verified": "on",
                "password1": self.password, "password2": self.password,
            })
            self.assertTrue(form.is_valid(), form.errors)
            user = form.save()
            self.assertEqual(user.role, role)
            self.assertEqual(user.is_staff, role == CustomUser.Role.ADMIN)
            self.assertFalse(user.is_superuser)
            self.assertEqual(user.category, 1 if role == CustomUser.Role.CLIENT else None)
        student = CustomUser.objects.create_user(
            email="student@example.com", phone="0612345699", password=self.password,
            first_name="Student", last_name="Account", category=CustomUser.Category.STUDENT,
        )
        student.workplace = "Other"
        with self.assertRaisesRegex(Exception, "workplace"):
            student.full_clean()
        self.assertFalse(account_admin.get_form(request, student)(data={
            "email": student.email, "phone": student.phone, "first_name": student.first_name,
            "last_name": student.last_name, "role": student.role, "category": 1,
            "workplace": "Other", "is_active": "on",
        }, instance=student).is_valid())


class AgentAdminTests(APITestCase):
    password = "Initial-Strong-Pass-932!"

    def setUp(self):
        cache.clear()
        self.admin = CustomUser.objects.create_user(
            email="admin@example.com", phone="0611111111", password=self.password,
            first_name="Admin", last_name="User", role=CustomUser.Role.ADMIN,
            email_verified=True,
        )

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

    def test_admin_location_forms_and_role_change(self):
        active = Location.objects.create(name="Central", address="A")
        inactive = Location.objects.create(name="Closed", address="B", is_active=False)
        request = RequestFactory().get("/admin/")
        request.user = self.admin
        agent_admin = admin.site._registry[Agent]
        form_class = agent_admin.get_form(request)
        form = form_class(data={"email": "assigned@example.com", "phone": "0666666666",
                                "first_name": "Assigned", "last_name": "Agent", "is_active": "on",
                                "password1": self.password, "password2": self.password,
                                "locations": [active.pk]})
        self.assertTrue(form.is_valid(), form.errors)
        agent = form.save()
        self.assertEqual(list(agent.locations.values_list("id", flat=True)), [active.pk])
        self.assertIn("locations", agent_admin.get_form(request, agent).base_fields)
        second = Location.objects.create(name="West", address="D")
        edit = agent_admin.get_form(request, agent)(data={
            "email": agent.email, "phone": agent.phone, "first_name": agent.first_name,
            "last_name": agent.last_name, "is_active": "on", "locations": [active.pk, second.pk],
        }, instance=agent)
        self.assertTrue(edit.is_valid(), edit.errors)
        edit.save()
        self.assertEqual(set(agent.locations.values_list("id", flat=True)), {active.pk, second.pk})
        self.assertNotIn("locations", admin.site._registry[Client].get_form(request).base_fields)
        invalid = form_class(data={"email": "invalid@example.com", "phone": "0677777777",
                                   "first_name": "Invalid", "last_name": "Agent", "password1": self.password,
                                   "password2": self.password, "locations": [inactive.pk]})
        self.assertFalse(invalid.is_valid())
        self.assertIn("locations", invalid.errors)
        active.is_active = False
        active.save(update_fields=["is_active"])
        self.assertIn(active, agent_admin.get_form(request, agent)(instance=agent).fields["locations"].queryset)
        user_admin = admin.site._registry[CustomUser]
        self.assertIn("locations", user_admin.get_form(request, agent).base_fields)
        change_form = user_admin.get_form(request, agent)(data={
            "email": agent.email, "phone": agent.phone, "first_name": agent.first_name,
            "last_name": agent.last_name, "role": CustomUser.Role.CLIENT,
            "category": CustomUser.Category.STUDENT, "is_active": "on",
            "locations": [active.pk],
        }, instance=agent)
        self.assertTrue(change_form.is_valid(), change_form.errors)
        agent = change_form.save()
        self.assertFalse(agent.locations.exists())
        self.assertNotIn("locations", str(user_admin.get_fieldsets(request, agent)))
        another = Location.objects.create(name="East", address="C")
        client_form = user_admin.get_form(request)(data={
            "email": "client2@example.com", "phone": "0688888888", "first_name": "Client",
            "last_name": "Two", "role": CustomUser.Role.CLIENT,
            "category": CustomUser.Category.STUDENT, "password1": self.password,
            "password2": self.password, "locations": [another.pk],
        })
        self.assertFalse(client_form.is_valid())
        self.assertIn("locations", client_form.errors)
