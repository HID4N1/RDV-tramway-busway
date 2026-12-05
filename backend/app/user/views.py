import secrets
import logging
import uuid
from datetime import datetime, timedelta, timezone as datetime_timezone
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, OperationalError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.permissions import IsAuthenticated
from rest_framework.permissions import BasePermission
from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from utility.identifiers import normalize_email, normalize_phone
from utility.email import enqueue_auth_email, render_auth_email
from .models import AuthEmailDelivery, AuthSession, CustomUser
from .serializers import (
    ClientProfileSerializer, EmailSerializer, LoginSerializer, RegisterSerializer,
    ResetPasswordSerializer, VerifySerializer, AgentSerializer, AgentCreateSerializer,
    AgentPasswordSerializer, ClientProfileUpdateSerializer, ClientPasswordChangeSerializer,
    ClientAdminSerializer, ClientAdminCreateSerializer,
    CategoryField,
)


class AuthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


logger = logging.getLogger(__name__)


def queue_delivery(user, kind, secret, expires_at, context, delivery_id=None):
    subject, text_body, html_body = render_auth_email(kind, context)
    delivery = AuthEmailDelivery.objects.create(
        id=delivery_id or uuid.uuid4(), user=user, kind=kind, secret=secret,
        recipient=user.email, expires_at=expires_at, next_attempt_at=timezone.now(),
        subject=subject, text_body=text_body, html_body=html_body,
    )
    outcome = {"enqueue_failed": False}
    def enqueue():
        try:
            enqueue_auth_email(delivery.pk)
        except Exception:
            outcome["enqueue_failed"] = True
            logger.error("Could not enqueue auth email delivery %s", delivery.pk)
            AuthEmailDelivery.objects.filter(pk=delivery.pk).delete()
    transaction.on_commit(enqueue)
    return outcome


class RegisterView(AuthView):

    def post(self, request):
        if not isinstance(request.data, dict):
            return Response({"detail": "Invalid request body."}, status=400)
        if "verification_code" in request.data:
            return self.verify(request)
        if request.data.get("action") == "resend":
            return self.resend(request)
        if str(request.data.get("role", "")).lower() in ("agent", "4"):
            return Response({"role": ["Agents must be created by an administrator."]}, status=400)
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = f"{secrets.randbelow(1000000):06d}"
        try:
            with transaction.atomic():
                now = timezone.now()
                user = CustomUser.objects.create_user(
                    **serializer.validated_data,
                    role=CustomUser.Role.CLIENT,
                    is_staff=False,
                    is_superuser=False,
                    email_verified=False,
                    verification_code_hash=make_password(code),
                    verification_expires_at=now + timedelta(
                        seconds=settings.EMAIL_VERIFICATION_TIMEOUT
                    ),
                    verification_sent_at=now,
                )
                outcome = queue_delivery(user, AuthEmailDelivery.Kind.VERIFY, code,
                               user.verification_expires_at,
                               {"code": code, "minutes": settings.EMAIL_VERIFICATION_TIMEOUT // 60})
        except IntegrityError:
            return Response(
                {"detail": "An account with this email, phone, or card serial number already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if outcome["enqueue_failed"]:
            return Response({"detail": "Account created, but verification email could not be queued. Try resending after 60 seconds."}, status=503)
        return Response(
            {"detail": "Account created. Check your email for a verification code."},
            status=status.HTTP_201_CREATED,
        )

    def resend(self, request):
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        generic = {"detail": "If the account is eligible, a verification email has been sent."}
        now = timezone.now()
        try:
            with transaction.atomic():
                eligible = CustomUser.objects.filter(
                    email=serializer.validated_data["email"], is_active=True, email_verified=False,
                ).filter(
                    Q(verification_sent_at__isnull=True)
                    | Q(verification_sent_at__lte=now - timedelta(
                        seconds=settings.EMAIL_VERIFICATION_RESEND_COOLDOWN
                    ))
                )
                previous_hash = eligible.values_list("verification_code_hash", flat=True).first()
                if previous_hash is None:
                    return Response(generic)
                code = f"{secrets.randbelow(1000000):06d}"
                while previous_hash and check_password(code, previous_hash):
                    code = f"{secrets.randbelow(1000000):06d}"
                # The conditional UPDATE claims the cooldown under SQLite's write lock.
                claimed = eligible.update(
                    verification_code_hash=make_password(code),
                    verification_expires_at=now + timedelta(seconds=settings.EMAIL_VERIFICATION_TIMEOUT),
                    verification_attempts=0,
                    verification_sent_at=now,
                )
                if claimed:
                    user = CustomUser.objects.get(email=serializer.validated_data["email"])
                    queue_delivery(user, AuthEmailDelivery.Kind.VERIFY, code,
                                   user.verification_expires_at,
                                   {"code": code, "minutes": settings.EMAIL_VERIFICATION_TIMEOUT // 60})
        except OperationalError:
            # A competing SQLite writer may hold the lock; no code was sent by this request.
            return Response(generic)
        except Exception:
            logger.error("Could not queue verification email")
            return Response(generic)
        return Response(generic)

    def verify(self, request):
        serializer = VerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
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
        except OperationalError:
            # SQLite can reject a concurrent writer instead of waiting for a row lock.
            return Response({"detail": "Invalid or expired verification code."}, status=400)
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
        if not valid or not user.is_active or not user.email_verified or user.role not in CustomUser.Role.values:
            return Response({"detail": "Invalid credentials or unavailable account."}, status=401)
        token = AccessToken.for_user(user)
        AuthSession.objects.filter(expires_at__lte=timezone.now()).delete()
        AuthSession.objects.create(
            jti=token["jti"], user=user,
            expires_at=datetime.fromtimestamp(token["exp"], tz=datetime_timezone.utc),
        )
        return Response({
            "access": str(token),
            "user": ClientProfileSerializer(user).data,
        })


class ForgotPasswordView(AuthView):
    def post(self, request):
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = CustomUser.objects.filter(
            email=serializer.validated_data["email"], is_active=True, email_verified=True,
            role=CustomUser.Role.CLIENT,
        ).first()
        if user and user.has_usable_password():
            delivery_id = uuid.uuid4()
            token = default_token_generator.make_token(user)
            query = urlencode({
                "uid": urlsafe_base64_encode(force_bytes(user.pk)),
                "token": token,
            })
            link = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/reset-password?{query}"
            try:
                with transaction.atomic():
                    user.reset_delivery_id = delivery_id
                    user.save(update_fields=["reset_delivery_id"])
                    queue_delivery(user, AuthEmailDelivery.Kind.RESET, token,
                                   timezone.now() + timedelta(seconds=settings.PASSWORD_RESET_TIMEOUT),
                                   {"link": link, "minutes": settings.PASSWORD_RESET_TIMEOUT // 60},
                                   delivery_id=delivery_id)
            except Exception:
                logger.error("Could not queue password reset email")
        return Response({"detail": "If the account is eligible, a password-reset email has been sent."})


class ResetPasswordView(AuthView):
    @staticmethod
    def get_user(uid, token, lock=False):
        if not uid or not token:
            return None
        try:
            user_id = urlsafe_base64_decode(uid).decode()
            users = CustomUser.objects.select_for_update() if lock else CustomUser.objects
            user = users.get(pk=user_id, is_active=True, email_verified=True,
                             role=CustomUser.Role.CLIENT)
        except (ValueError, TypeError, OverflowError, UnicodeDecodeError, CustomUser.DoesNotExist):
            return None
        return user if default_token_generator.check_token(user, token) else None

    def get(self, request):
        user = self.get_user(request.query_params.get("uid"), request.query_params.get("token"))
        if user is None:
            return Response({"detail": "Invalid or expired password-reset link."}, status=400)
        return Response({"first_name": user.first_name, "last_name": user.last_name})

    def post(self, request):
        # Validate shape before decoding the user ID; validate the password against that user below.
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            user = self.get_user(data["uid"], data["token"], lock=True)
            if user is None:
                return Response({"detail": "Invalid or expired password-reset link."}, status=400)
            serializer = ResetPasswordSerializer(data=request.data, context={"user": user})
            serializer.is_valid(raise_exception=True)
            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=["password"])
            AuthSession.objects.filter(user=user).delete()
        return Response({"detail": "Password reset successfully."})


class SessionView(APIView):
    permission_classes = [IsAuthenticated]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response

    def get(self, request):
        return Response({"user": ClientProfileSerializer(request.user).data})

    def post(self, request):
        token = request.auth
        AuthSession.objects.filter(jti=token["jti"], user=request.user).delete()
        return Response({"detail": "Signed out."})


class IsClient(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and
                    user.role == CustomUser.Role.CLIENT)


class ClientProfileView(APIView):
    permission_classes = [IsAuthenticated, IsClient]
    http_method_names = ["get", "patch", "head", "options"]

    def get(self, request):
        return Response(ClientProfileSerializer(request.user).data)

    def patch(self, request):
        reject_extra_fields(request.data, ClientProfileUpdateSerializer.Meta.fields)
        serializer = ClientProfileUpdateSerializer(
            request.user, data=request.data, partial=True,
        )
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = serializer.save()
        except IntegrityError:
            raise ValidationError({"detail": "The phone or card serial number is already in use."})
        return Response(ClientProfileSerializer(user).data)


class ClientPasswordChangeView(APIView):
    permission_classes = [IsAuthenticated, IsClient]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    http_method_names = ["post", "head", "options"]

    def post(self, request):
        reject_extra_fields(
            request.data,
            ("current_password", "new_password", "confirm_new_password"),
        )
        serializer = ClientPasswordChangeSerializer(
            data=request.data, context={"user": request.user},
        )
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return Response({"detail": "Password changed. Sign in again with your new password."})


class IsAccountAdmin(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and
                    (user.is_superuser or user.role == CustomUser.Role.ADMIN))


class AgentPagination(PageNumberPagination):
    page_size = 20


def reject_extra_fields(data, allowed):
    if not isinstance(data, dict):
        raise ValidationError({"detail": "Invalid request body."})
    extra = set(data) - set(allowed)
    if extra:
        raise ValidationError({field: ["This field is not allowed."] for field in sorted(extra)})


class AgentListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    pagination_class = AgentPagination

    def get_queryset(self):
        queryset = CustomUser.objects.filter(role=CustomUser.Role.AGENT).prefetch_related("locations").order_by("id")
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(first_name__icontains=search) | Q(last_name__icontains=search) |
                                       Q(email__icontains=search) | Q(phone__icontains=search))
        active = self.request.query_params.get("is_active")
        if active is not None:
            if active.lower() not in ("true", "false"):
                raise ValidationError({"is_active": "Use true or false."})
            queryset = queryset.filter(is_active=active.lower() == "true")
        location_id = self.request.query_params.get("location_id")
        if location_id is not None:
            try:
                location_id = int(location_id)
                if location_id < 1:
                    raise ValueError
            except ValueError:
                raise ValidationError({"location_id": "Use a positive integer."})
            queryset = queryset.filter(locations__id=location_id)
        assigned = self.request.query_params.get("assigned")
        if assigned is not None:
            if assigned.lower() not in ("true", "false"):
                raise ValidationError({"assigned": "Use true or false."})
            queryset = queryset.filter(locations__isnull=assigned.lower() == "false")
        return queryset.distinct()

    def get_serializer_class(self):
        return AgentCreateSerializer if self.request.method == "POST" else AgentSerializer

    def post(self, request, *args, **kwargs):
        reject_extra_fields(request.data, AgentCreateSerializer.Meta.fields)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data.copy()
        password = data.pop("password")
        locations = data.pop("location_ids", [])
        try:
            with transaction.atomic():
                user = CustomUser.objects.create_user(password=password, **data,
                    role=CustomUser.Role.AGENT, category=None, is_active=True,
                    is_staff=False, is_superuser=False, email_verified=True)
                user.locations.set(locations)
        except IntegrityError:
            raise ValidationError({"detail": "An account with this email or phone already exists."})
        return Response(AgentSerializer(user).data, status=201)


class AgentDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    serializer_class = AgentSerializer
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_queryset(self):
        return CustomUser.objects.filter(role=CustomUser.Role.AGENT).prefetch_related("locations")

    def update(self, request, *args, **kwargs):
        reject_extra_fields(request.data, ("first_name", "last_name", "email", "phone", "location_ids"))
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError:
            raise ValidationError({"detail": "An account with this email or phone already exists."})
        return Response(serializer.data)


class AgentActivationView(APIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]

    def patch(self, request, pk):
        reject_extra_fields(request.data, ("is_active",))
        if type(request.data.get("is_active")) is not bool:
            raise ValidationError({"is_active": "A boolean is required."})
        user = generics.get_object_or_404(CustomUser.objects.filter(role=CustomUser.Role.AGENT), pk=pk)
        user.is_active = request.data["is_active"]
        user.save(update_fields=["is_active"])
        return Response(AgentSerializer(user).data)


class AgentPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]

    def post(self, request, pk):
        reject_extra_fields(request.data, ("password",))
        user = generics.get_object_or_404(CustomUser.objects.filter(role=CustomUser.Role.AGENT), pk=pk)
        serializer = AgentPasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password updated."})


class ClientListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    pagination_class = AgentPagination

    def get_queryset(self):
        queryset = CustomUser.objects.filter(role=CustomUser.Role.CLIENT).order_by("id")
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(first_name__icontains=search) | Q(last_name__icontains=search) |
                                       Q(email__icontains=search) | Q(phone__icontains=search))
        for field in ("is_active", "email_verified"):
            value = self.request.query_params.get(field)
            if value is not None:
                if value.lower() not in ("true", "false"):
                    raise ValidationError({field: "Use true or false."})
                queryset = queryset.filter(**{field: value.lower() == "true"})
        category = self.request.query_params.get("category")
        if category is not None:
            if category not in CategoryField.public_to_database:
                raise ValidationError({"category": "Use student or employee."})
            queryset = queryset.filter(category=CategoryField.public_to_database[category])
        return queryset

    def get_serializer_class(self):
        return ClientAdminCreateSerializer if self.request.method == "POST" else ClientAdminSerializer

    def post(self, request, *args, **kwargs):
        reject_extra_fields(request.data, ("first_name", "last_name", "email", "phone", "category",
                                           "educational_establishment", "workplace", "email_verified", "password"))
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data.copy()
        password = data.pop("password")
        try:
            with transaction.atomic():
                user = CustomUser.objects.create_user(password=password, **data,
                    role=CustomUser.Role.CLIENT, is_active=True, is_staff=False,
                    is_superuser=False)
        except IntegrityError:
            raise ValidationError({"detail": "An account with this email or phone already exists."})
        return Response(ClientAdminSerializer(user).data, status=201)


class ClientDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, IsAccountAdmin]
    serializer_class = ClientAdminSerializer
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_queryset(self):
        return CustomUser.objects.filter(role=CustomUser.Role.CLIENT)

    def update(self, request, *args, **kwargs):
        reject_extra_fields(request.data, ("first_name", "last_name", "email", "phone", "category",
                                           "educational_establishment", "workplace", "email_verified"))
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError:
            raise ValidationError({"detail": "An account with this email or phone already exists."})
        return Response(serializer.data)


class ClientActivationView(AgentActivationView):
    def patch(self, request, pk):
        reject_extra_fields(request.data, ("is_active",))
        if type(request.data.get("is_active")) is not bool:
            raise ValidationError({"is_active": "A boolean is required."})
        user = generics.get_object_or_404(CustomUser.objects.filter(role=CustomUser.Role.CLIENT), pk=pk)
        user.is_active = request.data["is_active"]
        user.save(update_fields=["is_active"])
        return Response(ClientAdminSerializer(user).data)


class ClientPasswordView(AgentPasswordView):
    def post(self, request, pk):
        reject_extra_fields(request.data, ("password",))
        user = generics.get_object_or_404(CustomUser.objects.filter(role=CustomUser.Role.CLIENT), pk=pk)
        serializer = AgentPasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password updated."})
