from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models
import uuid

from utility.identifiers import normalize_email, normalize_phone
from .managers import CustomUserManager


class CustomUser(AbstractUser):
    class Role(models.IntegerChoices):
        CLIENT = 1, "Client"
        ADMIN = 2, "Admin"
        SUPERVISOR = 3, "Supervisor"

        @property
        def api_value(self):
            return self.name.lower()

    class Category(models.IntegerChoices):
        STUDENT = 1, "Student"
        EMPLOYEE = 2, "Employee"

    username = None
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=13, unique=True)
    category = models.PositiveSmallIntegerField(choices=Category.choices, null=True, blank=True)
    role = models.PositiveSmallIntegerField(choices=Role.choices, default=Role.CLIENT)
    educational_establishment = models.CharField(max_length=255, blank=True)
    workplace = models.CharField(max_length=255, blank=True)
    subscription_card_serial_number = models.CharField(
        max_length=255, unique=True, null=True, blank=True,
    )
    email_verified = models.BooleanField(default=False)
    verification_code_hash = models.CharField(max_length=128, blank=True)
    verification_expires_at = models.DateTimeField(null=True, blank=True)
    verification_attempts = models.PositiveSmallIntegerField(default=0)
    verification_sent_at = models.DateTimeField(null=True, blank=True)
    reset_delivery_id = models.UUIDField(null=True, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name", "phone"]
    objects = CustomUserManager()

    class Meta(AbstractUser.Meta):
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(category__in=[1, 2], category__isnull=False)
                           | models.Q(role__in=[2, 3], category__isnull=True)),
                name="user_valid_category",
            ),
            models.CheckConstraint(condition=models.Q(role__in=[1, 2, 3]), name="user_valid_role"),
            models.CheckConstraint(
                condition=~models.Q(category=1) | models.Q(workplace=""),
                name="user_student_no_workplace",
            ),
            models.CheckConstraint(
                condition=~models.Q(category=2) | models.Q(educational_establishment=""),
                name="user_employee_no_school",
            ),
        ]

    @staticmethod
    def profile_errors(category, educational_establishment, workplace):
        if category == CustomUser.Category.STUDENT and workplace and workplace.strip():
            return {"workplace": "This field does not apply to the selected category."}
        if category == CustomUser.Category.EMPLOYEE and educational_establishment and educational_establishment.strip():
            return {"educational_establishment": "This field does not apply to the selected category."}
        return {}

    def clean(self):
        super().clean()
        self.educational_establishment = self.educational_establishment.strip()
        self.workplace = self.workplace.strip()
        errors = self.profile_errors(self.category, self.educational_establishment, self.workplace)
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.email = normalize_email(self.email)
        self.phone = normalize_phone(self.phone)
        self.educational_establishment = self.educational_establishment.strip()
        self.workplace = self.workplace.strip()
        self.subscription_card_serial_number = (
            self.subscription_card_serial_number or ""
        ).strip() or None
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email


class AuthSession(models.Model):
    jti = models.CharField(max_length=64, primary_key=True)
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="auth_sessions")
    expires_at = models.DateTimeField(db_index=True)


class AuthEmailDelivery(models.Model):
    class Kind(models.TextChoices):
        VERIFY = "verify", "Verification"
        RESET = "reset", "Password reset"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE)
    kind = models.CharField(max_length=6, choices=Kind.choices)
    secret = models.TextField()  # short-lived code or reset token; remove after processing
    recipient = models.EmailField()
    subject = models.CharField(max_length=200)
    text_body = models.TextField()
    html_body = models.TextField()
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    next_attempt_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
