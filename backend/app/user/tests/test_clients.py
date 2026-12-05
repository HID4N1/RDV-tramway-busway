from django.test import override_settings
from rest_framework.test import APITestCase

from ..models import AuthSession, CustomUser


@override_settings(REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"auth": "1000/minute"}})
class ClientManagementTests(APITestCase):
    base = "/api/v1/auth/clients/"
    password = "Initial-Strong-Pass-932!"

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

    def authorize(self, user):
        response = self.client.post("/api/v1/auth/login/", {
            "identifier": user.email, "password": self.password,
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {response.data["access"]}')

    def test_list_filters_and_permissions(self):
        self.assertEqual(self.client.get(self.base).status_code, 401)
        self.authorize(self.client_user)
        self.assertEqual(self.client.get(self.base).status_code, 403)
        self.authorize(self.admin)
        response = self.client.get(self.base, {"page": 1, "category": "student",
                                               "email_verified": "true", "is_active": "true"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], self.client_user.pk)
        self.assertEqual(self.client.get(self.base, {"category": "unknown"}).status_code, 400)
        self.assertEqual(self.client.get(self.base + f"{self.admin.pk}/").status_code, 404)

    def test_create_edit_activation_and_password(self):
        self.authorize(self.admin)
        data = {"first_name": "Sara", "last_name": "Bennani", "email": "Sara@example.com",
                "phone": "0633333333", "category": "student", "password": self.password,
                "email_verified": True}
        created = self.client.post(self.base, data, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["email"], "sara@example.com")
        self.assertTrue(created.data["email_verified"])
        url = f'{self.base}{created.data["id"]}/'
        self.assertEqual(self.client.patch(url, {"role": "admin"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 405)
        changed = self.client.patch(url, {"email": "new@example.com"}, format="json")
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertFalse(changed.data["email_verified"])
        self.assertEqual(self.client.patch(url, {"category": "employee", "workplace": "Office"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(url + "activation/", {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.client.post(url + "password/", {"password": "Replacement-Strong-Pass-824!"}, format="json").status_code, 200)
        self.assertFalse(AuthSession.objects.filter(user_id=created.data["id"]).exists())
