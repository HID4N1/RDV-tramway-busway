import re
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.forms import Select, modelform_factory
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from .models import CustomUser


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}},
)
class AuthTests(APITestCase):
    password = "Initial-Strong-Pass-932!"
    new_password = "Replacement-Strong-Pass-824!"
    base = "/api/v1/auth/"

    def setUp(self):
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
        self.payload.update(is_staff=True, is_superuser=True, email_verified=True)
        self.register()
        user = CustomUser.objects.get()
        self.assertFalse(user.is_staff or user.is_superuser or user.email_verified)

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
        for _ in range(5):
            self.assertEqual(self.verify("wrong-code").status_code, 400)
        self.assertEqual(self.verify(code).status_code, 400)
        user = CustomUser.objects.get()
        self.assertEqual(user.verification_attempts, 5)
        self.assertFalse(user.email_verified)

    def test_expired_verification_code(self):
        code = self.register()
        CustomUser.objects.update(verification_expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.verify(code).status_code, 400)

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
        future = default_token_generator._now() + timedelta(seconds=3601)
        with patch.object(default_token_generator, "_now", return_value=future):
            self.assertEqual(self.post("reset-password", data).status_code, 400)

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
            self.assertEqual(self.client.get(self.base + operation + "/").status_code, 405)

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
        with self.assertRaises(ValueError):
            CustomUser.objects.create_superuser(
                email="other@example.com", phone="0612345678", is_staff=False
            )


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
        MigrationExecutor(connection).migrate(self.migrate_to)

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
