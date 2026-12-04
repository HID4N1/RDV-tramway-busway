from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase
from app.user.models import AuthSession, CustomUser


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class ClientManagementTests(APITestCase):
    base = "/api/v1/auth/clients/"
    password = "StrongPass#2026!"

    def tearDown(self):
        cache.clear()
        super().tearDown()

    def setUp(self):
        self.admin = self.user("admin", "0611111111", CustomUser.Role.ADMIN, verified=True)
        self.client_user = self.user("client", "0622222222", CustomUser.Role.CLIENT, verified=True)
        self.agent = self.user("agent", "0633333333", CustomUser.Role.AGENT, verified=True)
        self.payload = {"first_name": "New", "last_name": "Client", "email": "NEW@example.com",
                        "phone": "0644444444", "category": "student", "educational_establishment": "College",
                        "password": self.password}

    def user(self, name, phone, role, verified=False):
        return CustomUser.objects.create_user(email=f"{name}@example.com", phone=phone,
            first_name=name.title(), last_name="One", password=self.password, role=role,
            category=CustomUser.Category.STUDENT if role == CustomUser.Role.CLIENT else None,
            educational_establishment="School" if role == CustomUser.Role.CLIENT else "",
            email_verified=verified)

    def authorize(self, user):
        response = self.client.post("/api/v1/auth/login/", {"identifier": user.email, "password": self.password}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {response.data["access"]}')
        return response.data["access"]

    def test_authorization_scope_and_delete(self):
        self.assertEqual(self.client.get(self.base).status_code, 401)
        self.authorize(self.client_user)
        self.assertEqual(self.client.get(self.base).status_code, 403)
        self.authorize(self.agent)
        self.assertEqual(self.client.get(self.base).status_code, 403)
        self.authorize(self.admin)
        self.assertEqual([row["id"] for row in self.client.get(self.base).data["results"]], [self.client_user.pk])
        for other in (self.admin, self.agent):
            url = f"{self.base}{other.pk}/"
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertEqual(self.client.patch(url, {"first_name": "Wrong"}, format="json").status_code, 404)
            self.assertEqual(self.client.patch(url + "activation/", {"is_active": False}, format="json").status_code, 404)
            self.assertEqual(self.client.post(url + "password/", {"password": self.password}, format="json").status_code, 404)
        self.assertEqual(self.client.delete(f"{self.base}{self.client_user.pk}/").status_code, 405)

    def test_creation_filters_validation(self):
        self.authorize(self.admin)
        for field in ("role", "is_staff", "is_superuser", "groups", "locations", "is_active", "subscription_card_serial_number"):
            response = self.client.post(self.base, {**self.payload, field: True}, format="json")
            self.assertEqual(response.status_code, 400, (field, response.data))
        self.assertEqual(self.client.post(self.base, {**self.payload, "password": "weak"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(self.base, {**self.payload, "workplace": "Office"}, format="json").status_code, 400)
        response = self.client.post(self.base, self.payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        user = CustomUser.objects.get(pk=response.data["id"])
        self.assertEqual((user.role, user.email, user.email_verified), (CustomUser.Role.CLIENT, "new@example.com", False))
        self.assertNotIn("password", response.data)
        self.assertEqual(self.client.post("/api/v1/auth/login/", {"identifier": user.email, "password": self.password}).status_code, 401)
        self.assertEqual(self.client.get(self.base, {"category": "student", "email_verified": "false", "search": "new@"}).data["count"], 1)
        self.assertEqual(self.client.get(self.base, {"is_active": "false"}).data["count"], 0)
        for params in ({"category": "other"}, {"email_verified": "maybe"}, {"is_active": "maybe"}):
            self.assertEqual(self.client.get(self.base, params).status_code, 400)
        self.assertEqual(self.client.post(self.base, {**self.payload, "email": "CLIENT@EXAMPLE.COM", "phone": "0655555555"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(self.base, {**self.payload, "email": "unique@example.com", "phone": self.client_user.phone}, format="json").status_code, 400)

    def test_profile_email_change_and_verification(self):
        self.authorize(self.admin)
        url = f"{self.base}{self.client_user.pk}/"
        self.assertEqual(self.client.patch(url, {"category": "employee"}, format="json").status_code, 400)
        response = self.client.patch(url, {"category": "employee", "educational_establishment": "", "workplace": "Office"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        for field in ("role", "password", "is_active", "date_joined", "locations", "verification_code_hash"):
            self.assertEqual(self.client.patch(url, {field: "x"}, format="json").status_code, 400)
        old_token = self.authorize(self.client_user)
        self.authorize(self.admin)
        self.client_user.verification_code_hash = make_password("123456")
        self.client_user.verification_expires_at = timezone.now() + timezone.timedelta(minutes=5)
        self.client_user.save(update_fields=["verification_code_hash", "verification_expires_at"])
        response = self.client.patch(url, {"email": "changed@example.com"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.client_user.refresh_from_db()
        self.assertFalse(self.client_user.email_verified)
        self.assertEqual(self.client_user.verification_code_hash, "")
        self.assertEqual(self.client.post("/api/v1/auth/register/", {"email": self.client_user.email, "verification_code": "123456"}, format="json").status_code, 400)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old_token}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)
        self.authorize(self.admin)
        self.assertEqual(self.client.patch(url, {"email_verified": True}, format="json").status_code, 200)
        response = self.client.patch(url, {"email": "approved@example.com", "email_verified": True}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["email_verified"])
        self.assertEqual(response.data["email"], "approved@example.com")

    def test_activation_and_password(self):
        self.authorize(self.admin)
        response = self.client.post(self.base, {**self.payload, "email_verified": True}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        user = CustomUser.objects.get(pk=response.data["id"])
        old_token = self.authorize(user)
        self.authorize(self.admin)
        activation = f"{self.base}{user.pk}/activation/"
        self.assertEqual(self.client.patch(activation, {"is_active": "false"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(activation, {"is_active": False}, format="json").status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old_token}")
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)
        self.authorize(self.admin)
        self.assertEqual(self.client.patch(activation, {"is_active": True}, format="json").status_code, 200)
        password_url = f"{self.base}{user.pk}/password/"
        self.assertEqual(self.client.post(password_url, {"password": "weak"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(password_url, {"password": "AnotherStrong#2026!"}, format="json").status_code, 200)
        self.assertFalse(AuthSession.objects.filter(user=user).exists())
        self.assertEqual(self.client.post("/api/v1/auth/login/", {"identifier": user.email, "password": self.password}, format="json").status_code, 401)
