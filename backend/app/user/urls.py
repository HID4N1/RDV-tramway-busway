from django.urls import path

from .views import ForgotPasswordView, LoginView, RegisterView, ResetPasswordView, SessionView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="forgot-password"),
    path("reset-password/", ResetPasswordView.as_view(), name="reset-password"),
    path("session/", SessionView.as_view(), name="auth-session"),
]
