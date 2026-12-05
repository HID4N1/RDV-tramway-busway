from django.urls import path

from .views import (ForgotPasswordView, LoginView, RegisterView, ResetPasswordView, SessionView,
                    AgentListCreateView, AgentDetailView, AgentActivationView, AgentPasswordView,
                    ClientProfileView, ClientPasswordChangeView,
                    ClientListCreateView, ClientDetailView, ClientActivationView,
                    ClientPasswordView)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="forgot-password"),
    path("reset-password/", ResetPasswordView.as_view(), name="reset-password"),
    path("session/", SessionView.as_view(), name="auth-session"),
    path("profile/", ClientProfileView.as_view(), name="client-profile"),
    path("change-password/", ClientPasswordChangeView.as_view(), name="client-change-password"),

    path("agents/", AgentListCreateView.as_view(), name="agent-list"),
    path("agents/<int:pk>/", AgentDetailView.as_view(), name="agent-detail"),
    path("agents/<int:pk>/activation/", AgentActivationView.as_view(), name="agent-activation"),
    path("agents/<int:pk>/password/", AgentPasswordView.as_view(), name="agent-password"),
    path("clients/", ClientListCreateView.as_view(), name="client-list"),
    path("clients/<int:pk>/", ClientDetailView.as_view(), name="client-detail"),
    path("clients/<int:pk>/activation/", ClientActivationView.as_view(), name="client-activation"),
    path("clients/<int:pk>/password/", ClientPasswordView.as_view(), name="client-password"),
]
