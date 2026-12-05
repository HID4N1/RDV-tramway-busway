from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
import uuid

from utility.identifiers import normalize_email, normalize_phone
from .managers import CustomUserManager


class CustomUser(AbstractUser):
    class Role(models.IntegerChoices):
        CLIENT = 1, "Client"
        ADMIN = 2, "Admin"
        SUPERVISOR = 3, "Supervisor"
        AGENT = 4, "Agent"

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
    locations = models.ManyToManyField("places.Location", related_name="agents", blank=True)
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
        indexes = [models.Index(fields=["role", "id"], name="user_role_id_idx")]
        constraints = [
            models.UniqueConstraint(Lower("email"), name="user_email_case_insensitive_unique"),
            models.CheckConstraint(
                condition=(models.Q(category__in=[1, 2], category__isnull=False)
                           | models.Q(role__in=[2, 3, 4], category__isnull=True)),
                name="user_valid_category",
            ),
            models.CheckConstraint(condition=models.Q(role__in=[1, 2, 3, 4]), name="user_valid_role"),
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
        previous = type(self).objects.filter(pk=self.pk).values("password", "is_active", "role", "is_superuser").first() if self.pk else None
        if self.is_superuser:
            self.role = self.Role.ADMIN
        if self.role == self.Role.AGENT:
            self.email_verified = True
            self.category = None
            self.educational_establishment = ""
            self.workplace = ""
            self.subscription_card_serial_number = None
            if kwargs.get("update_fields") is not None and previous and previous["role"] != self.role:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {
                    "email_verified", "category", "educational_establishment", "workplace",
                    "subscription_card_serial_number",
                }
        if not self.is_superuser:
            self.is_staff = self.role == self.Role.ADMIN
            if previous and previous["role"] != self.role and kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {"is_staff"}
        self.email = normalize_email(self.email)
        self.phone = normalize_phone(self.phone)
        self.educational_establishment = self.educational_establishment.strip()
        self.workplace = self.workplace.strip()
        self.subscription_card_serial_number = (
            self.subscription_card_serial_number or ""
        ).strip() or None
        super().save(*args, **kwargs)
        if previous and previous["role"] == self.Role.AGENT and self.role != self.Role.AGENT:
            self.locations.clear()
        if not self.is_superuser and (previous is None or previous["role"] != self.role or previous["is_superuser"]):
            from django.contrib.auth.models import Group
            managed = Group.objects.filter(name="RDV Account Administrators").first()
            if managed:
                if previous and (previous["role"] != self.role or previous["is_superuser"]):
                    self.groups.clear()
                    self.user_permissions.clear()
                if self.role == self.Role.ADMIN:
                    self.groups.add(managed)
                else:
                    self.groups.remove(managed)
        if previous and (previous["password"] != self.password or
                         previous["is_active"] != self.is_active or previous["role"] != self.role):
            AuthSession.objects.filter(user=self).delete()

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
        PASSWORD_CHANGE = "password_change", "Password change verification"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE)
    kind = models.CharField(max_length=16, choices=Kind.choices)
    secret = models.TextField()  # short-lived code or reset token; remove after processing
    recipient = models.EmailField()
    subject = models.CharField(max_length=200)
    text_body = models.TextField()
    html_body = models.TextField()
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    next_attempt_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)


class PasswordChangeChallenge(models.Model):
    user = models.OneToOneField(
        CustomUser, on_delete=models.CASCADE, related_name="password_change_challenge",
    )
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    sent_at = models.DateTimeField()


class Agent(CustomUser):
    class Meta:
        proxy = True
        verbose_name = "Agent"
        verbose_name_plural = "Agents"


class Client(CustomUser):
    class Meta:
        proxy = True
        verbose_name = "Client"
        verbose_name_plural = "Clients"
