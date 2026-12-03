from django.contrib.auth.models import AbstractUser
from django.db import models

from utility.identifiers import normalize_email, normalize_phone
from .managers import CustomUserManager


class CustomUser(AbstractUser):
    class Category(models.IntegerChoices):
        STUDENT = 1, "Student"
        EMPLOYEE = 2, "Employee"

    username = None
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=13, unique=True)
    category = models.PositiveSmallIntegerField(choices=Category.choices, null=True, blank=True)
    educational_establishment = models.CharField(max_length=255, blank=True)
    workplace = models.CharField(max_length=255, blank=True)
    subscription_card_serial_number = models.CharField(
        max_length=255, unique=True, null=True, blank=True,
    )
    email_verified = models.BooleanField(default=False)
    verification_code_hash = models.CharField(max_length=128, blank=True)
    verification_expires_at = models.DateTimeField(null=True, blank=True)
    verification_attempts = models.PositiveSmallIntegerField(default=0)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name", "phone"]
    objects = CustomUserManager()

    class Meta(AbstractUser.Meta):
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(category__in=[1, 2], category__isnull=False)
                    | (models.Q(category__isnull=True)
                       & (models.Q(is_staff=True) | models.Q(is_superuser=True)))
                ),
                name="user_valid_category",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = normalize_email(self.email)
        self.phone = normalize_phone(self.phone)
        self.subscription_card_serial_number = (
            self.subscription_card_serial_number or ""
        ).strip() or None
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email
