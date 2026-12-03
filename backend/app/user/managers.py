from django.contrib.auth.base_user import BaseUserManager

from utility.identifiers import normalize_email, normalize_phone


class CustomUserManager(BaseUserManager):
    use_in_migrations = True

    @classmethod
    def normalize_email(cls, email):
        return normalize_email(email)

    def create_user(self, email, password=None, **extra_fields):
        if not email or not extra_fields.get("phone"):
            raise ValueError("Email and phone are required.")
        user = self.model(
            email=self.normalize_email(email),
            **{**extra_fields, "phone": normalize_phone(extra_fields["phone"])},
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        from .models import CustomUser

        extra_fields.setdefault("role", CustomUser.Role.ADMIN)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("email_verified", True)
        for field in ("is_staff", "is_superuser", "is_active", "email_verified"):
            if extra_fields.get(field) is not True:
                raise ValueError(f"A superuser must have {field}=True.")
        if extra_fields["role"] != CustomUser.Role.ADMIN:
            raise ValueError("A superuser must have role=ADMIN.")
        return self.create_user(email, password, **extra_fields)
