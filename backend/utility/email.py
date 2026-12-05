import logging
import random
from datetime import timedelta
from email.utils import parsedate_to_datetime

from anymail.exceptions import AnymailError, AnymailRequestsAPIError
from django.conf import settings
from django.contrib.auth.hashers import check_password
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import timezone
from django_q.tasks import async_task, schedule

from app.user.models import AuthEmailDelivery, PasswordChangeChallenge

logger = logging.getLogger(__name__)


class EmailDeliveryError(Exception):
    def __init__(self, category, retry_after=None):
        self.category = category
        self.retry_after = retry_after
        super().__init__(category)


def render_auth_email(kind, context):
    if kind == AuthEmailDelivery.Kind.VERIFY:
        name = "verification"
        subject = "Verify your RDVTRAMWAYBUSWAY account"
    elif kind == AuthEmailDelivery.Kind.PASSWORD_CHANGE:
        name = "password_change"
        subject = "Verify your RDVTRAMWAYBUSWAY password change"
    else:
        name = "password_reset"
        subject = "Reset your RDVTRAMWAYBUSWAY password"
    return (subject, render_to_string(f"email/{name}.txt", context),
            render_to_string(f"email/{name}.html", context))


def send_auth_email(delivery):
    """One recipient, with the development override applied at the last moment."""
    recipient = settings.DEV_EMAIL_OVERRIDE if settings.DEBUG else delivery.recipient
    message = EmailMultiAlternatives(delivery.subject, delivery.text_body,
                                     settings.DEFAULT_FROM_EMAIL, [recipient], cc=[], bcc=[])
    message.attach_alternative(delivery.html_body, "text/html")
    message.idempotency_key = f"{delivery.kind}-email/{delivery.user_id}/{delivery.pk}"
    try:
        if message.send(fail_silently=False) != 1:
            raise EmailDeliveryError("no_delivery")
    except AnymailRequestsAPIError as exc:
        response = exc.response
        status = exc.status_code
        try:
            code = response.json().get("name", "") or response.json().get("error", "")
        except (AttributeError, ValueError, TypeError):
            code = ""
        if code in {"daily_quota_exceeded", "monthly_quota_exceeded"}:
            category = "quota"
        elif code == "concurrent_idempotent_requests":
            category = "temporary"
        elif status == 429 and code in {"rate_limit_exceeded", ""}:
            category = "rate_limit"
        elif status and status >= 500:
            category = "temporary"
        elif status is None:
            category = "network"
        else:
            category = "permanent"
        retry_after = None
        if response is not None and category in {"rate_limit", "temporary"}:
            header = response.headers.get("Retry-After")
            if header:
                try:
                    retry_after = max(0, int(header))
                except ValueError:
                    try:
                        retry_after = max(0, int((parsedate_to_datetime(header) - timezone.now()).total_seconds()))
                    except (ValueError, TypeError, OverflowError):
                        pass
        raise EmailDeliveryError(category, retry_after) from None
    except AnymailError:
        raise EmailDeliveryError("permanent") from None
    except Exception:
        raise EmailDeliveryError("unexpected") from None


def enqueue_auth_email(delivery_id):
    task_id = async_task("utility.email.deliver_auth_email", str(delivery_id), save=False)
    if not task_id:
        raise EmailDeliveryError("enqueue")


def deliver_auth_email(delivery_id):
    delivery = AuthEmailDelivery.objects.select_related("user").filter(pk=delivery_id).first()
    if delivery is None:
        return "missing"
    user = delivery.user
    now = timezone.now()
    if now < delivery.next_attempt_at:
        return "deferred"
    password_change = (
        PasswordChangeChallenge.objects.filter(user=user).first()
        if delivery.kind == AuthEmailDelivery.Kind.PASSWORD_CHANGE else None
    )
    valid = (now < delivery.expires_at and user.is_active and
             (delivery.kind == "verify" and not user.email_verified and
              user.verification_expires_at == delivery.expires_at and
              user.verification_code_hash and check_password(delivery.secret, user.verification_code_hash) and
              user.verification_attempts < settings.EMAIL_VERIFICATION_MAX_ATTEMPTS or
              delivery.kind == "reset" and user.email_verified and user.has_usable_password() and
              user.reset_delivery_id == delivery.pk and
              default_token_generator.check_token(user, delivery.secret) or
              delivery.kind == AuthEmailDelivery.Kind.PASSWORD_CHANGE and password_change and
              password_change.expires_at == delivery.expires_at and
              password_change.attempts < settings.EMAIL_VERIFICATION_MAX_ATTEMPTS and
              check_password(delivery.secret, password_change.code_hash)))
    if not valid:
        delivery.delete()
        return "skipped"
    try:
        send_auth_email(delivery)
    except EmailDeliveryError as exc:
        delivery.attempts += 1
        logger.warning("Auth email delivery %s failed: %s", delivery.pk, exc.category)
        if exc.category not in {"rate_limit", "temporary", "network"} or delivery.attempts >= 4:
            delivery.delete()
            return "failed"
        delay = (exc.retry_after if exc.retry_after is not None else
                 min(120, 2 ** delivery.attempts + random.uniform(0, 2)))
        next_run = now + timedelta(seconds=delay)
        if next_run >= delivery.expires_at:
            delivery.delete()
            return "expired"
        delivery.next_attempt_at = next_run
        delivery.save(update_fields=["attempts", "next_attempt_at"])
        try:
            schedule("utility.email.deliver_auth_email", str(delivery.pk), next_run=next_run,
                     repeats=1)
        except Exception:
            logger.error("Could not schedule auth email retry %s", delivery.pk)
            delivery.delete()
            return "failed"
        return "retry"
    delivery.delete()
    return "accepted"
