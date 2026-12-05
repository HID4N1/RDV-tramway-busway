from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.utils import timezone

from .models import AuthSession, CustomUser


class SessionJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if (
            not user.email_verified
            or user.role not in CustomUser.Role.values
            or not AuthSession.objects.filter(
                jti=validated_token["jti"], user=user, expires_at__gt=timezone.now()
            ).exists()
        ):
            raise AuthenticationFailed("Session unavailable.")
        return user
