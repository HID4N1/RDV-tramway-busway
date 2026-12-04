import re
import os
import threading
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from django.contrib.auth.tokens import default_token_generator
from django.contrib.auth.hashers import check_password, make_password
from django.contrib import admin
from django.core.management import call_command
from django.test import RequestFactory
from django.core import mail
from django.core.cache import cache
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.forms import Select, modelform_factory
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase, APIClient
from rest_framework_simplejwt.tokens import AccessToken

from .models import AuthEmailDelivery, CustomUser


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}},
)
class AuthTests(APITestCase):
    password = "Initial-Strong-Pass-932!"
    new_password = "Replacement-Strong-Pass-824!"
    base = "/api/v1/auth/"

    def setUp(self):
        # Run committed callbacks and the worker inline only in these legacy flow tests.
        from utility.email import deliver_auth_email
        self.commit_patch = patch("app.user.views.transaction.on_commit", side_effect=lambda callback: callback())
        self.queue_patch = patch("app.user.views.enqueue_auth_email", side_effect=deliver_auth_email)
        self.commit_patch.start()
        self.queue_patch.start()
        self.addCleanup(self.commit_patch.stop)
        self.addCleanup(self.queue_patch.stop)
        cache.clear()
        self.payload = {
            "first_name": "Sara",
            "last_name": "Bennani",
            "email": "Sara@Example.COM",
            "phone": "0612345678",
            "category": "student",
            "password": self.password,
        }

    def post(self, operation, data):
        return self.client.post(self.base + operation + "/", data, format="json")

    def register(self):
        response = self.post("register", self.payload)
        self.assertEqual(response.status_code, 201, response.data)
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        return code

    def verify(self, code):
        return self.post("register", {
            "email": " SARA@example.com ", "verification_code": code,
        })

    def verified_user(self):
        self.assertEqual(self.verify(self.register()).status_code, 200)
        return CustomUser.objects.get()

    def reset_data(self):
        response = self.post("forgot-password", {"email": "SARA@example.com"})
        self.assertEqual(response.status_code, 200)
        link = re.search(r"https?://\S+", mail.outbox[-1].body).group(0)
        query = parse_qs(urlparse(link).query)
        return {
            "uid": query["uid"][0], "token": query["token"][0],
            "new_password": self.new_password,
        }

    def login(self, identifier="sara@example.com", password=None):
        return self.post("login", {
            "identifier": identifier, "password": password or self.password,
        })

    def test_complete_flow(self):
        code = self.register()
        user = CustomUser.objects.get()
        self.assertFalse(user.email_verified)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertTrue(user.check_password(self.password))
        self.assertNotEqual(user.verification_code_hash, code)
        self.assertEqual(user.phone, "+212612345678")
        self.assertEqual(self.verify(code).status_code, 200)
        for identifier in ("SARA@EXAMPLE.COM", "0612345678", "+212612345678"):
            response = self.login(identifier)
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(set(response.data), {"access", "user"})
            self.assertEqual(AccessToken(response.data["access"])["user_id"], str(user.pk))
        data = self.reset_data()
        self.assertEqual(self.post("reset-password", data).status_code, 200)
        self.assertEqual(self.login(password=self.new_password).status_code, 200)
        self.assertEqual(self.login(password=self.password).status_code, 401)
        self.assertEqual(self.post("reset-password", data).status_code, 400)

    def test_session_revocation_and_role_change(self):
        user = self.verified_user()
        access = self.login().data["access"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        url = self.base + "session/"
        self.assertEqual(client.get(url).data["user"]["role"], "client")
        user.role = CustomUser.Role.SUPERVISOR
        user.category = None
        user.save(update_fields=["role", "category"])
        self.assertEqual(client.get(url).status_code, 401)
        access = self.login().data["access"]
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(client.get(url).data["user"]["role"], "supervisor")
        self.assertEqual(client.post(url).status_code, 200)
        self.assertEqual(client.get(url).status_code, 401)
        self.assertEqual(client.get(url).status_code, 401)

    def test_password_reset_revokes_copied_session(self):
        self.verified_user()
        access = self.login().data["access"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(client.get(self.base + "session/").status_code, 200)
        data = self.reset_data()
        self.assertEqual(self.post("reset-password", data).status_code, 200)
        self.assertEqual(client.get(self.base + "session/").status_code, 401)

    def test_expired_session_token_is_rejected(self):
        self.verified_user()
        access = self.login().data["access"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        future = timezone.now() + timedelta(minutes=16)
        with patch("rest_framework_simplejwt.tokens.aware_utcnow", return_value=future):
            self.assertEqual(client.get(self.base + "session/").status_code, 401)

    def test_registration_mail_failure_is_recoverable(self):
        from utility.email import EmailDeliveryError
        with patch("utility.email.send_auth_email", side_effect=EmailDeliveryError("permanent")):
            response = self.post("register", self.payload)
        self.assertEqual(response.status_code, 201)
        user = CustomUser.objects.get()
        self.assertFalse(user.email_verified)
        user.verification_sent_at = timezone.now() - timedelta(seconds=60)
        user.save(update_fields=["verification_sent_at"])
        self.assertEqual(self.post("register", {"email": user.email, "action": "resend"}).status_code, 200)

    def test_malformed_registration_and_unknown_role(self):
        self.assertEqual(self.post("register", ["unexpected"]).status_code, 400)
        user = self.verified_user()
        user.role = 99
        # The database check blocks invalid roles; emulate a bad legacy row in memory.
        with patch("app.user.views.CustomUser.objects.filter") as users:
            users.return_value.first.return_value = user
            self.assertEqual(self.login().status_code, 401)

    def test_normalized_duplicates(self):
        self.register()
        for changes, field in (
            ({"email": " sara@example.com ", "phone": "0712345678"}, "email"),
            ({"email": "another@example.com", "phone": "+212612345678"}, "phone"),
            ({"email": "another@example.com", "phone": "00212612345678"}, "phone"),
        ):
            response = self.post("register", {**self.payload, **changes})
            self.assertEqual(response.status_code, 400)
            self.assertIn(field, response.data)
        self.assertEqual(CustomUser.objects.count(), 1)

    def test_database_enforces_normalized_uniqueness(self):
        self.register()
        for email, phone in (
            ("SARA@example.com", "0712345678"),
            ("other@example.com", "+212612345678"),
        ):
            with self.assertRaises(IntegrityError), transaction.atomic():
                CustomUser.objects.create_user(
                    email=email, phone=phone, password=self.password,
                    first_name="Other", last_name="Client", category=CustomUser.Category.EMPLOYEE,
                )

    def test_public_registration_ignores_privileges(self):
        self.payload.update(role="admin", is_staff=True, is_superuser=True, email_verified=True,
                            groups=[1], user_permissions=[1])
        self.register()
        user = CustomUser.objects.get()
        self.assertFalse(user.is_staff or user.is_superuser or user.email_verified)
        self.assertEqual(user.role, CustomUser.Role.CLIENT)
        self.assertFalse(user.groups.exists() or user.user_permissions.exists())

    def test_unverified_inactive_and_invalid_login(self):
        code = self.register()
        self.assertEqual(self.login().status_code, 401)
        self.verify(code)
        self.assertEqual(self.login(password="incorrect").status_code, 401)
        self.assertEqual(self.login(identifier="nobody@example.com").status_code, 401)
        self.assertEqual(self.login(identifier="invalid-phone").status_code, 401)
        CustomUser.objects.update(is_active=False)
        self.assertEqual(self.login().status_code, 401)

    def test_invalid_and_reused_verification_codes(self):
        code = self.register()
        wrong = "000000" if code != "000000" else "111111"
        self.assertEqual(self.verify(wrong).status_code, 400)
        self.assertEqual(self.verify(code).status_code, 200)
        self.assertEqual(self.verify(code).status_code, 400)
        user = CustomUser.objects.get()
        self.assertEqual(user.verification_code_hash, "")
        self.assertIsNone(user.verification_expires_at)

    def test_verification_attempt_limit(self):
        code = self.register()
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            self.assertEqual(self.verify(wrong).status_code, 400)
        self.assertEqual(self.verify(code).status_code, 400)
        user = CustomUser.objects.get()
        self.assertEqual(user.verification_attempts, 5)
        self.assertFalse(user.email_verified)

    def test_expired_verification_code(self):
        code = self.register()
        CustomUser.objects.update(verification_expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.verify(code).status_code, 400)

    def test_resend_cooldown_boundary_and_replacement(self):
        start = timezone.now()
        with patch("app.user.views.timezone.now", return_value=start):
            old_code = self.register()
        user = CustomUser.objects.get()
        before = (user.verification_code_hash, user.verification_expires_at, user.verification_attempts)
        with patch("app.user.views.timezone.now", return_value=start + timedelta(seconds=59)):
            response = self.post("register", {"email": " SARA@EXAMPLE.COM ", "action": "resend"})
        user.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual((user.verification_code_hash, user.verification_expires_at,
                          user.verification_attempts), before)
        with patch("app.user.views.timezone.now", return_value=start + timedelta(seconds=60)):
            response = self.post("register", {"email": "sara@example.com", "action": "resend"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 2)
        new_code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        self.assertNotEqual(new_code, old_code)
        self.assertEqual(self.verify(old_code).status_code, 400)
        self.assertEqual(self.verify(new_code).status_code, 200)

    def test_resend_recovers_exhaustion_and_expiry(self):
        self.register()
        CustomUser.objects.update(verification_attempts=5, verification_expires_at=timezone.now() - timedelta(seconds=1),
                                  verification_sent_at=timezone.now() - timedelta(seconds=60))
        response = self.post("register", {"email": "sara@example.com", "action": "resend"})
        self.assertEqual(response.status_code, 200)
        user = CustomUser.objects.get()
        self.assertEqual(user.verification_attempts, 0)
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        self.assertEqual(self.verify(code).status_code, 200)

    def test_resend_generic_eligibility_and_mail_failure(self):
        unknown = self.post("register", {"email": "unknown@example.com", "action": "resend"})
        self.assertEqual(unknown.status_code, 200)
        self.register()
        mail.outbox.clear()
        user = CustomUser.objects.get()
        user.verification_sent_at = timezone.now() - timedelta(seconds=60)
        user.save(update_fields=["verification_sent_at"])
        old_hash = user.verification_code_hash
        with patch("app.user.views.enqueue_auth_email", side_effect=RuntimeError("queue down")):
            failed = self.post("register", {"email": user.email, "action": "resend"})
        self.assertEqual(failed.status_code, 200)
        user.refresh_from_db()
        self.assertNotEqual(user.verification_code_hash, old_hash)
        self.assertEqual(AuthEmailDelivery.objects.count(), 0)
        user.is_active = False
        user.save(update_fields=["is_active"])
        inactive = self.post("register", {"email": user.email, "action": "resend"})
        user.is_active = True
        user.email_verified = True
        user.save(update_fields=["is_active", "email_verified"])
        verified = self.post("register", {"email": user.email, "action": "resend"})
        for response in (inactive, verified):
            self.assertEqual(response.status_code, unknown.status_code)
            self.assertEqual(response.data, unknown.data)
        self.assertEqual(len(mail.outbox), 0)

    def test_unknown_verification_email(self):
        response = self.post("register", {
            "email": "unknown@example.com", "verification_code": "123456",
        })
        self.assertEqual(response.status_code, 400)

    def test_forgot_password_generic_response_and_eligibility(self):
        unknown = self.post("forgot-password", {"email": "unknown@example.com"})
        self.assertEqual(len(mail.outbox), 0)
        code = self.register()
        mail.outbox.clear()
        pending = self.post("forgot-password", {"email": "sara@example.com"})
        self.assertEqual(len(mail.outbox), 0)
        self.verify(code)
        eligible = self.post("forgot-password", {"email": "sara@example.com"})
        self.assertEqual(len(mail.outbox), 1)
        CustomUser.objects.update(is_active=False)
        inactive = self.post("forgot-password", {"email": "sara@example.com"})
        self.assertEqual(len(mail.outbox), 1)
        for response in (pending, eligible, inactive):
            self.assertEqual(response.status_code, unknown.status_code)
            self.assertEqual(response.data, unknown.data)

    @override_settings(FRONTEND_BASE_URL="https://frontend.example/portal/")
    def test_reset_link_uses_frontend_base_url(self):
        self.verified_user()
        self.reset_data()
        self.assertIn("https://frontend.example/portal/reset-password?", mail.outbox[-1].body)

    def test_invalid_reset_tokens_and_identifiers(self):
        self.verified_user()
        data = self.reset_data()
        for changes in (
            {"token": "invalid"},
            {"uid": "invalid"},
            {"uid": "OTk5OTk5"},
            {"uid": "!" * 100},
        ):
            self.assertEqual(self.post("reset-password", {**data, **changes}).status_code, 400)
        self.assertEqual(self.login().status_code, 200)

    def test_expired_reset_token(self):
        self.verified_user()
        data = self.reset_data()
        link = self.client.get(self.base + "reset-password/", {"uid": data["uid"], "token": data["token"]})
        self.assertEqual(link.status_code, 200)
        self.assertEqual(link.data, {"first_name": "Sara", "last_name": "Bennani"})
        still_valid = default_token_generator._now() + timedelta(seconds=599)
        with patch.object(default_token_generator, "_now", return_value=still_valid):
            self.assertEqual(self.client.get(self.base + "reset-password/", {"uid": data["uid"], "token": data["token"]}).status_code, 200)
        future = default_token_generator._now() + timedelta(seconds=601)
        with patch.object(default_token_generator, "_now", return_value=future):
            self.assertEqual(self.client.get(self.base + "reset-password/", {"uid": data["uid"], "token": data["token"]}).status_code, 400)
            self.assertEqual(self.post("reset-password", data).status_code, 400)
        self.assertEqual(self.client.get(self.base + "reset-password/", {"uid": data["uid"], "token": "invalid"}).status_code, 400)

    def test_reset_rejects_inactive_account(self):
        self.verified_user()
        data = self.reset_data()
        CustomUser.objects.update(is_active=False)
        self.assertEqual(self.post("reset-password", data).status_code, 400)

    def test_registration_validation(self):
        for changes in (
            {"password": "123"},
            {"email": "invalid"},
            {"phone": "123"},
            {"category": "administrator"},
            {"first_name": ""},
            {"last_name": ""},
        ):
            self.assertEqual(self.post("register", {**self.payload, **changes}).status_code, 400)
        self.assertEqual(CustomUser.objects.count(), 0)

    def test_reset_password_validation_preserves_token(self):
        self.verified_user()
        data = self.reset_data()
        for password in ("123", "sara@example.com"):
            response = self.post("reset-password", {**data, "new_password": password})
            self.assertEqual(response.status_code, 400)
            self.assertIn("new_password", response.data)
        self.assertEqual(self.post("reset-password", data).status_code, 200)

    def test_missing_fields_and_post_only(self):
        for operation in ("register", "login", "forgot-password", "reset-password"):
            self.assertEqual(self.post(operation, {}).status_code, 400)
            self.assertEqual(self.client.get(self.base + operation + "/").status_code, 400 if operation == "reset-password" else 405)

    def test_auth_throttling(self):
        with patch("rest_framework.throttling.ScopedRateThrottle.THROTTLE_RATES", {"auth": "2/minute"}):
            self.assertEqual(self.post("login", {}).status_code, 400)
            self.assertEqual(self.post("forgot-password", {}).status_code, 400)
            self.assertEqual(self.post("register", {}).status_code, 429)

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


    def test_category_and_optional_organizations(self):
        for index, (category, organization) in enumerate((
            ("student", None), ("student", "educational_establishment"),
            ("employee", None), ("employee", "workplace"),
        )):
            with self.subTest(category=category, organization=organization):
                payload = {
                    **self.payload, "email": f"client{index}@example.com",
                    "phone": f"061234560{index}", "category": category,
                }
                if organization:
                    payload[organization] = "  Organization  "
                self.assertEqual(self.post("register", payload).status_code, 201)
                user = CustomUser.objects.get(email=payload["email"])
                self.assertEqual(user.category, {"student": 1, "employee": 2}[category])
                if organization:
                    self.assertEqual(getattr(user, organization), "Organization")
                user.email_verified = True
                user.save()
                response = self.login(identifier=payload["email"])
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data["user"]["category"], category)
                self.assertNotIn("password", response.data["user"])
                self.assertIsNone(user.subscription_card_serial_number)

    def test_invalid_category_values(self):
        for category in ("other", 1, 2, "1", "2", "", None):
            with self.subTest(category=category):
                response = self.post("register", {**self.payload, "category": category})
                self.assertEqual(response.status_code, 400)
                self.assertIn("category", response.data)
        payload = self.payload.copy()
        del payload["category"]
        self.assertIn("category", self.post("register", payload).data)

    def test_incompatible_organizations(self):
        for category, field in (("student", "workplace"), ("employee", "educational_establishment")):
            response = self.post("register", {**self.payload, "category": category, field: "Other"})
            self.assertEqual(response.status_code, 400)
            self.assertIn(field, response.data)
        self.assertEqual(CustomUser.objects.count(), 0)

    def test_blank_incompatible_organizations_allowed(self):
        for index, category in enumerate(("student", "employee")):
            response = self.post("register", {
                **self.payload, "email": f"blank{index}@example.com", "phone": f"061234560{index}",
                "category": category, "workplace": "  ", "educational_establishment": "  ",
            })
            self.assertEqual(response.status_code, 201)

    def test_optional_and_unique_card_serial(self):
        for index, serial in enumerate((None, "", "   ", "  00001234  ")):
            response = self.post("register", {
                **self.payload, "email": f"card{index}@example.com", "phone": f"061234560{index}",
                "subscription_card_serial_number": serial,
            })
            self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(CustomUser.objects.filter(subscription_card_serial_number__isnull=True).count(), 3)
        user = CustomUser.objects.get(subscription_card_serial_number="00001234")
        response = self.post("register", {**self.payload, "subscription_card_serial_number": " 00001234 "})
        self.assertEqual(response.status_code, 400)
        self.assertIn("subscription_card_serial_number", response.data)
        with self.assertRaises(IntegrityError), transaction.atomic():
            CustomUser.objects.exclude(pk=user.pk).update(subscription_card_serial_number="00001234")

    def test_database_category_constraint(self):
        user = self.verified_user()
        for category in (0, 3, None):
            with self.subTest(category=category), self.assertRaises(IntegrityError), transaction.atomic():
                CustomUser.objects.filter(pk=user.pk).update(category=category)

    def test_database_role_and_profile_constraints(self):
        user = self.verified_user()
        for changes in ({"role": 0}, {"role": 5}, {"workplace": "Other"}):
            with self.subTest(changes=changes), self.assertRaises(IntegrityError), transaction.atomic():
                CustomUser.objects.filter(pk=user.pk).update(**changes)
        user.category = CustomUser.Category.EMPLOYEE
        user.save(update_fields=["category"])
        with self.assertRaises(IntegrityError), transaction.atomic():
            CustomUser.objects.filter(pk=user.pk).update(educational_establishment="School")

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

    def test_roles_share_login_and_keep_account_checks(self):
        for index, role in enumerate(CustomUser.Role):
            user = CustomUser.objects.create_user(
                email=f"role{index}@example.com", phone=f"061234560{index}",
                first_name="Role", last_name="Test", password=self.password, role=role,
                category=CustomUser.Category.STUDENT if role == CustomUser.Role.CLIENT else None,
                email_verified=True,
            )
            response = self.login(identifier=user.email)
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data["user"]["role"], role.api_value)
            user.email_verified = False
            user.save(update_fields=["email_verified"])
            self.assertEqual(self.login(identifier=user.email).status_code,
                             200 if role == CustomUser.Role.AGENT else 401)
            user.email_verified = True
            user.is_active = False
            user.save(update_fields=["email_verified", "is_active"])
            self.assertEqual(self.login(identifier=user.email).status_code, 401)

    def test_admin_role_and_profile_forms(self):
        from .admin import AccountAdmin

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

    def test_old_unversioned_routes_removed(self):
        for operation in ("register", "login", "forgot-password", "reset-password"):
            self.assertEqual(self.client.post(f"/api/auth/{operation}/", {}, format="json").status_code, 404)


class CategoryMigrationTests(TransactionTestCase):
    migrate_from = [("user", "0001_initial")]
    migrate_to = [("user", "0002_client_profile")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        self.old_user = executor.loader.project_state(self.migrate_from).apps.get_model("user", "CustomUser")
        self.addCleanup(self.restore_schema)

    def restore_schema(self):
        # Invalid fixtures must be repaired before restoring the latest schema.
        with connection.cursor() as cursor:
            cursor.execute("UPDATE user_customuser SET category = 'student' WHERE category = 'unexpected'")
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        model = executor.loader.project_state(self.migrate_to).apps.get_model("user", "CustomUser")
        model.objects.filter(is_staff=True, is_superuser=False, category__isnull=True).update(category=1)
        MigrationExecutor(connection).migrate([("user", "0005_customuser_reset_delivery_id_authemaildelivery")])

    def create_old_user(self, category, index, **extra):
        return self.old_user.objects.create(
            email=f"old{index}@example.com", phone=f"+21261234560{index}",
            first_name="Existing", last_name="Client", category=category,
            password="pbkdf2_sha256$existing$hash", email_verified=True,
            verification_code_hash="existing-code-hash", verification_attempts=2,
            verification_expires_at=timezone.now(), **extra,
        )

    def test_existing_accounts_are_preserved(self):
        original = [
            self.create_old_user("student", 0), self.create_old_user("employee", 1),
            self.create_old_user("", 2, is_staff=True),
            self.create_old_user("", 3, is_superuser=True),
        ]
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        user_model = executor.loader.project_state(self.migrate_to).apps.get_model("user", "CustomUser")
        for old, category in zip(original, (1, 2, None, None)):
            user = user_model.objects.get(pk=old.pk)
            self.assertEqual(user.category, category)
            for field in ("email", "phone", "first_name", "last_name", "password", "email_verified",
                          "verification_code_hash", "verification_attempts", "verification_expires_at",
                          "is_staff", "is_superuser", "date_joined"):
                self.assertEqual(getattr(user, field), getattr(old, field))
            self.assertIsNone(user.subscription_card_serial_number)

    def test_unexpected_category_aborts_without_changes(self):
        student = self.create_old_user("student", 0)
        invalid = self.create_old_user("unexpected", 1)
        with self.assertRaisesRegex(RuntimeError, "Unexpected user categories.*unexpected"):
            MigrationExecutor(connection).migrate(self.migrate_to)
        self.assertEqual(self.old_user.objects.get(pk=student.pk).category, "student")
        self.assertEqual(self.old_user.objects.get(pk=invalid.pk).category, "unexpected")
        self.old_user.objects.filter(pk=invalid.pk).update(category="employee")

    def test_empty_client_category_aborts(self):
        user = self.create_old_user("", 0)
        with self.assertRaisesRegex(RuntimeError, "Unexpected user categories"):
            MigrationExecutor(connection).migrate(self.migrate_to)
        self.assertEqual(self.old_user.objects.get(pk=user.pk).category, "")
        self.old_user.objects.filter(pk=user.pk).update(category="student")


class RoleMigrationTests(TransactionTestCase):
    old = [("user", "0002_client_profile")]
    new = [("user", "0003_remove_customuser_user_valid_category_and_more")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.old)
        self.old_user = executor.loader.project_state(self.old).apps.get_model("user", "CustomUser")
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(self.new))

    def create_old_user(self, index, **extra):
        return self.old_user.objects.create(
            email=f"legacy{index}@example.com", phone=f"+21261234560{index}",
            first_name="Legacy", last_name="Account", password="pbkdf2_sha256$legacy$hash",
            email_verified=True, **extra,
        )

    def test_backfill_preserves_accounts_and_privileges(self):
        client = self.create_old_user(0, category=1)
        admin_user = self.create_old_user(1, category=None, is_staff=True, is_superuser=True)
        MigrationExecutor(connection).migrate(self.new)
        model = MigrationExecutor(connection).loader.project_state(self.new).apps.get_model("user", "CustomUser")
        for old, role in ((client, 1), (admin_user, 2)):
            user = model.objects.get(pk=old.pk)
            self.assertEqual(user.role, role)
            for field in ("email", "phone", "password", "email_verified", "is_staff", "is_superuser", "category"):
                self.assertEqual(getattr(user, field), getattr(old, field))

    def test_staff_without_category_aborts_with_id(self):
        user = self.create_old_user(0, category=None, is_staff=True)
        with self.assertRaisesRegex(RuntimeError, f"IDs \\[{user.pk}\\]"):
            MigrationExecutor(connection).migrate(self.new)
        self.assertEqual(self.old_user.objects.get(pk=user.pk).password, user.password)
        self.old_user.objects.filter(pk=user.pk).update(category=1)


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class ConcurrentResendTests(TransactionTestCase):
    def test_two_resends_claim_one_code(self):
        user = CustomUser.objects.create_user(
            email="concurrent@example.com", phone="0612345678", password="Strong-Pass-932!",
            first_name="Concurrent", last_name="Account", category=CustomUser.Category.STUDENT,
            verification_sent_at=timezone.now() - timedelta(seconds=60),
        )
        sending = threading.Event()
        release = threading.Event()
        sent = []
        results = []

        def slow_mail(*args, **kwargs):
            sent.append(args[0])
            sending.set()
            release.wait(timeout=5)
            return 1

        def request():
            try:
                response = APIClient().post("/api/v1/auth/register/", {
                    "email": user.email, "action": "resend",
                }, format="json")
                results.append(response.status_code)
            finally:
                release.set()

        with patch("app.user.views.enqueue_auth_email", side_effect=slow_mail):
            worker = threading.Thread(target=request)
            worker.start()
            self.assertTrue(sending.wait(timeout=5))
            request()
            worker.join(timeout=5)
        self.assertFalse(worker.is_alive())
        self.assertEqual(results, [200, 200])
        self.assertEqual(len(sent), 1)


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class ConcurrentVerifyTests(TransactionTestCase):
    def test_code_can_be_claimed_only_once(self):
        code = "123456"
        user = CustomUser.objects.create_user(
            email="concurrent-verify@example.com", phone="0612345678", password="Strong-Pass-932!",
            first_name="Concurrent", last_name="Verify", category=CustomUser.Category.STUDENT,
            verification_code_hash=make_password(code),
            verification_expires_at=timezone.now() + timedelta(minutes=10),
        )
        barrier = threading.Barrier(2)
        results = []

        def check_together(value, hashed):
            barrier.wait(timeout=5)
            return check_password(value, hashed)

        def request():
            response = APIClient().post("/api/v1/auth/register/", {
                "email": user.email, "verification_code": code,
            }, format="json")
            results.append(response.status_code)

        with patch("app.user.views.check_password", side_effect=check_together):
            workers = [threading.Thread(target=request) for _ in range(2)]
            for worker in workers: worker.start()
            for worker in workers: worker.join(timeout=10)
        self.assertTrue(all(not worker.is_alive() for worker in workers))
        self.assertIn(sorted(results), ([200, 400], [400, 400]))
        user.refresh_from_db()
        if not user.email_verified:
            response = APIClient().post("/api/v1/auth/register/", {
                "email": user.email, "verification_code": code,
            }, format="json")
            self.assertEqual(response.status_code, 200)
            user.refresh_from_db()
        self.assertTrue(user.email_verified)
        self.assertEqual(user.verification_code_hash, "")
