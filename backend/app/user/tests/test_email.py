from datetime import timedelta
import os
import runpy
from unittest.mock import patch

from django.contrib.auth.hashers import make_password
from django.core import mail
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from requests import Response

from utility.email import EmailDeliveryError, deliver_auth_email, send_auth_email
from ..models import AuthEmailDelivery, CustomUser


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
                   DEFAULT_FROM_EMAIL="RDV <onboarding@resend.dev>")
class AuthEmailTests(TestCase):
    def setUp(self):
        self.user = CustomUser.objects.create_user(
            email="recipient@example.com", phone="0612345678", password="Strong-Pass-932!",
            first_name="Sara", last_name="Bennani", category=CustomUser.Category.STUDENT,
        )
        self.code = "123456"
        self.expiry = timezone.now() + timedelta(minutes=10)
        self.user.verification_code_hash = make_password(self.code)
        self.user.verification_expires_at = self.expiry
        self.user.save(update_fields=["verification_code_hash", "verification_expires_at"])
        self.delivery = AuthEmailDelivery.objects.create(
            user=self.user, kind="verify", secret=self.code, recipient=self.user.email,
            expires_at=self.expiry, next_attempt_at=timezone.now(),
            subject="Verify account", text_body="Your code is 123456",
            html_body="<p>Your code is <b>123456</b></p>",
        )

    @override_settings(DEBUG=True, DEV_EMAIL_OVERRIDE="delivered@resend.dev")
    def test_development_override_and_bodies(self):
        send_auth_email(self.delivery)
        message = mail.outbox[-1]
        self.assertEqual(message.to, ["delivered@resend.dev"])
        self.assertEqual(message.cc, [])
        self.assertEqual(message.bcc, [])
        self.assertEqual(message.body, "Your code is 123456")
        self.assertEqual(message.alternatives[0].content, "<p>Your code is <b>123456</b></p>")

    @override_settings(DEBUG=False, DEV_EMAIL_OVERRIDE="")
    def test_production_real_recipient_and_key(self):
        send_auth_email(self.delivery)
        message = mail.outbox[-1]
        self.assertEqual(message.to, ["recipient@example.com"])
        self.assertEqual(message.idempotency_key,
                         f"verify-email/{self.user.pk}/{self.delivery.pk}")

    def test_expired_consumed_and_superseded_skip(self):
        with patch("utility.email.send_auth_email") as send:
            self.delivery.expires_at = timezone.now() - timedelta(seconds=1)
            self.delivery.save(update_fields=["expires_at"])
            self.assertEqual(deliver_auth_email(self.delivery.pk), "skipped")
            send.assert_not_called()
            self.delivery.expires_at = self.expiry
            self.delivery.pk = None
            self.delivery.save()
            self.user.email_verified = True
            self.user.save(update_fields=["email_verified"])
            self.assertEqual(deliver_auth_email(self.delivery.pk), "skipped")
            send.assert_not_called()

    def test_retry_keeps_delivery_payload_and_key(self):
        original = (self.delivery.pk, self.delivery.secret, self.delivery.text_body,
                    self.delivery.html_body)
        with patch("utility.email.send_auth_email", side_effect=EmailDeliveryError("temporary")), \
             patch("utility.email.schedule") as scheduled:
            self.assertEqual(deliver_auth_email(self.delivery.pk), "retry")
            scheduled.assert_called_once()
        self.delivery.refresh_from_db()
        self.assertEqual((self.delivery.pk, self.delivery.secret, self.delivery.text_body,
                          self.delivery.html_body), original)
        self.delivery.next_attempt_at = timezone.now() - timedelta(seconds=1)
        self.delivery.save(update_fields=["next_attempt_at"])
        sent_ids = []
        with patch("utility.email.send_auth_email", side_effect=lambda delivery: sent_ids.append(delivery.pk)):
            self.assertEqual(deliver_auth_email(self.delivery.pk), "accepted")
            self.assertEqual(sent_ids, [original[0]])

    def test_quota_does_not_retry(self):
        with patch("utility.email.send_auth_email", side_effect=EmailDeliveryError("quota")), \
             patch("utility.email.schedule") as scheduled:
            self.assertEqual(deliver_auth_email(self.delivery.pk), "failed")
            scheduled.assert_not_called()
        self.assertFalse(AuthEmailDelivery.objects.filter(pk=self.delivery.pk).exists())

    def test_reset_supersession_skips_old_delivery(self):
        from django.contrib.auth.tokens import default_token_generator
        self.user.email_verified = True
        self.user.save(update_fields=["email_verified"])
        token = default_token_generator.make_token(self.user)
        old = AuthEmailDelivery.objects.create(
            user=self.user, kind="reset", secret=token, recipient=self.user.email,
            expires_at=self.expiry, next_attempt_at=timezone.now(),
            subject="Reset", text_body="link", html_body="<p>link</p>")
        current = AuthEmailDelivery.objects.create(
            user=self.user, kind="reset", secret=token, recipient=self.user.email,
            expires_at=self.expiry, next_attempt_at=timezone.now(),
            subject="Reset", text_body="link", html_body="<p>link</p>")
        self.user.reset_delivery_id = current.pk
        self.user.save(update_fields=["reset_delivery_id"])
        with patch("utility.email.send_auth_email") as send:
            self.assertEqual(deliver_auth_email(old.pk), "skipped")
            send.assert_not_called()
            self.assertEqual(deliver_auth_email(current.pk), "accepted")
            send.assert_called_once()

    @override_settings(EMAIL_BACKEND="utility.resend_backend.EmailBackend",
                       ANYMAIL={"RESEND_API_KEY": "test-key", "REQUESTS_TIMEOUT": 8},
                       DEBUG=False, DEV_EMAIL_OVERRIDE="")
    def test_resend_http_idempotency_header(self):
        response = Response()
        response.status_code = 200
        response._content = b'{"id":"email-test"}'
        with patch("requests.Session.request", return_value=response) as request:
            send_auth_email(self.delivery)
        kwargs = request.call_args.kwargs
        self.assertEqual(kwargs["headers"]["Idempotency-Key"],
                         f"verify-email/{self.user.pk}/{self.delivery.pk}")
        self.assertNotIn("Idempotency-Key", kwargs["json"] if "json" in kwargs else {})
        self.assertEqual(kwargs["timeout"], 8)

    @override_settings(EMAIL_BACKEND="utility.resend_backend.EmailBackend",
                       ANYMAIL={"RESEND_API_KEY": "test-key", "REQUESTS_TIMEOUT": 8},
                       DEBUG=False, DEV_EMAIL_OVERRIDE="")
    def test_structured_quota_error(self):
        response = Response()
        response.status_code = 429
        response._content = b'{"name":"daily_quota_exceeded","message":"limit"}'
        with patch("requests.Session.request", return_value=response):
            with self.assertRaises(EmailDeliveryError) as error:
                send_auth_email(self.delivery)
        self.assertEqual(error.exception.category, "quota")

    def test_registration_enqueues_after_commit_and_resend_uses_new_key(self):
        from rest_framework.test import APIClient
        payload = {"first_name": "Other", "last_name": "Person", "email": "other@example.com",
                   "phone": "0612345679", "category": "student", "password": "Strong-Pass-932!"}
        with patch("app.user.views.enqueue_auth_email") as enqueue:
            with self.captureOnCommitCallbacks(execute=False) as callbacks:
                response = APIClient().post("/api/v1/auth/register/", payload, format="json")
                self.assertEqual(response.status_code, 201)
                enqueue.assert_not_called()
            self.assertEqual(len(callbacks), 1)
            first = AuthEmailDelivery.objects.get(user__email="other@example.com")
            callbacks[0]()
            self.assertEqual(enqueue.call_args.args[0], first.pk)
            CustomUser.objects.filter(email="other@example.com").update(
                verification_sent_at=timezone.now() - timedelta(seconds=61))
            with self.captureOnCommitCallbacks(execute=False) as more:
                response = APIClient().post("/api/v1/auth/register/",
                                            {"email": "other@example.com", "action": "resend"},
                                            format="json")
                self.assertEqual(response.status_code, 200)
            self.assertEqual(len(more), 1)
            second = AuthEmailDelivery.objects.filter(user__email="other@example.com").exclude(pk=first.pk).get()
            self.assertNotEqual(first.pk, second.pk)
            more[0]()
            self.assertEqual(enqueue.call_args.args[0], second.pk)
            with patch("utility.email.send_auth_email") as send:
                self.assertEqual(deliver_auth_email(first.pk), "skipped")
                send.assert_not_called()


class EmailConfigurationTests(SimpleTestCase):
    def load_config(self, **changes):
        environment = {"DEBUG": "true", "DJANGO_SECRET_KEY": "x" * 60,
                       "RESEND_API_KEY": "test-key", "EMAIL_FROM": "RDV <onboarding@resend.dev>",
                       "DEV_EMAIL_OVERRIDE": "delivered@resend.dev",
                       "DJANGO_ALLOWED_HOSTS": "example.com", "FRONTEND_BASE_URL": "https://example.com"}
        environment.update(changes)
        with patch.dict(os.environ, environment, clear=True), patch("dotenv.load_dotenv"):
            return runpy.run_path(str(settings.BASE_DIR / "config" / "settings.py"))

    def test_unsafe_development_override_is_rejected(self):
        with self.assertRaises(ImproperlyConfigured):
            self.load_config(DEV_EMAIL_OVERRIDE="")

    def test_production_requires_real_sender_and_no_override(self):
        with self.assertRaises(ImproperlyConfigured):
            self.load_config(DEBUG="false")
        with self.assertRaises(ImproperlyConfigured):
            self.load_config(DEBUG="false", DEV_EMAIL_OVERRIDE="",
                             EMAIL_FROM="RDV <onboarding@resend.dev>")
        config = self.load_config(DEBUG="false", DEV_EMAIL_OVERRIDE="",
                                  EMAIL_FROM="RDV <mail@example.com>")
        self.assertEqual(config["DEFAULT_FROM_EMAIL"], "RDV <mail@example.com>")
