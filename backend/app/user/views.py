import secrets
from datetime import timedelta
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from utility.identifiers import normalize_email, normalize_phone
from .models import CustomUser
from .serializers import (
    ClientProfileSerializer, EmailSerializer, LoginSerializer, RegisterSerializer,
    ResetPasswordSerializer, VerifySerializer,
)


class AuthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterView(AuthView):
    def post(self, request):
        if "verification_code" in request.data:
            return self.verify(request)
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = f"{secrets.randbelow(1000000):06d}"
        try:
            with transaction.atomic():
                user = CustomUser.objects.create_user(
                    **serializer.validated_data,
                    is_staff=False,
                    is_superuser=False,
                    email_verified=False,
                    verification_code_hash=make_password(code),
                    verification_expires_at=timezone.now() + timedelta(
                        seconds=settings.EMAIL_VERIFICATION_TIMEOUT
                    ),
                )
        except IntegrityError:
            return Response(
                {"detail": "An account with this email, phone, or card serial number already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        send_mail(
            "Verify your RDVTRAMWAYBUSWAY account",
            f"Your verification code is {code}. It expires in "
            f"{settings.EMAIL_VERIFICATION_TIMEOUT // 60} minutes.",
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
        )
        return Response(
            {"detail": "Account created. Check your email for a verification code."},
            status=status.HTTP_201_CREATED,
        )

    def verify(self, request):
        serializer = VerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user = CustomUser.objects.select_for_update().filter(
                email=serializer.validated_data["email"]
            ).first()
            if (
                not user or user.email_verified or not user.is_active
                or not user.verification_code_hash
                or not user.verification_expires_at
                or user.verification_expires_at <= timezone.now()
                or user.verification_attempts >= settings.EMAIL_VERIFICATION_MAX_ATTEMPTS
            ):
                return Response({"detail": "Invalid or expired verification code."}, status=400)
            user.verification_attempts += 1
            valid = check_password(
                serializer.validated_data["verification_code"], user.verification_code_hash
            )
            if valid:
                user.email_verified = True
                user.verification_code_hash = ""
                user.verification_expires_at = None
            user.save(update_fields=[
                "verification_attempts", "email_verified",
                "verification_code_hash", "verification_expires_at",
            ])
        if not valid:
            return Response({"detail": "Invalid or expired verification code."}, status=400)
        return Response({"detail": "Email verified. You can now log in."})


class LoginView(AuthView):
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["identifier"]
        try:
            lookup = (
                {"email": normalize_email(identifier)} if "@" in identifier
                else {"phone": normalize_phone(identifier)}
            )
            user = CustomUser.objects.filter(**lookup).first()
        except DjangoValidationError:
            user = None
        password = serializer.validated_data["password"]
        if user is None:
            make_password(password)
            valid = False
        else:
            valid = user.check_password(password)
        if not valid or not user.is_active or not user.email_verified:
            return Response({"detail": "Invalid credentials or unavailable account."}, status=401)
        return Response({
            "access": str(AccessToken.for_user(user)),
            "user": ClientProfileSerializer(user).data,
        })


class ForgotPasswordView(AuthView):
    def post(self, request):
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = CustomUser.objects.filter(
            email=serializer.validated_data["email"], is_active=True, email_verified=True
        ).first()
        if user and user.has_usable_password():
            query = urlencode({
                "uid": urlsafe_base64_encode(force_bytes(user.pk)),
                "token": default_token_generator.make_token(user),
            })
            link = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/reset-password?{query}"
            send_mail(
                "Reset your RDVTRAMWAYBUSWAY password",
                f"Reset your password using this link: {link}",
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
            )
        return Response({"detail": "If the account is eligible, a password-reset email has been sent."})


class ResetPasswordView(AuthView):
    def post(self, request):
        # Validate shape before decoding the user ID; validate the password against that user below.
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            try:
                user_id = urlsafe_base64_decode(data["uid"]).decode()
                user = CustomUser.objects.select_for_update().get(
                    pk=user_id, is_active=True, email_verified=True
                )
            except (ValueError, TypeError, OverflowError, UnicodeDecodeError, CustomUser.DoesNotExist):
                user = None
            if user is None or not default_token_generator.check_token(user, data["token"]):
                return Response({"detail": "Invalid or expired password-reset link."}, status=400)
            serializer = ResetPasswordSerializer(data=request.data, context={"user": user})
            serializer.is_valid(raise_exception=True)
            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=["password"])
        return Response({"detail": "Password reset successfully."})
