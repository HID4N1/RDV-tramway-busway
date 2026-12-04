from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm
from django.core.exceptions import ValidationError
from django.db.models import Q

from utility.identifiers import normalize_email, normalize_phone
from app.places.models import Location
from .models import Agent, Client, CustomUser


class AgentLocationsFormMixin:
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance.pk and self.instance.role == CustomUser.Role.AGENT:
            self.fields["locations"].queryset = Location.objects.filter(
                Q(is_active=True) | Q(agents=self.instance)
            ).distinct()

    def clean_locations(self):
        locations = self.cleaned_data["locations"]
        role = self.cleaned_data.get("role", getattr(self, "fixed_role", None))
        if role is None:
            role = self.instance.role
        if role != CustomUser.Role.AGENT and locations:
            if self.instance.pk and self.instance.role == CustomUser.Role.AGENT:
                return Location.objects.none()
            raise ValidationError("Only agents may have location assignments.")
        return locations


class AccountCreationForm(AgentLocationsFormMixin, AdminUserCreationForm):
    locations = forms.ModelMultipleChoiceField(
        queryset=Location.objects.filter(is_active=True), required=False,
        widget=forms.SelectMultiple(attrs={"size": 8}),
    )
    class Meta(AdminUserCreationForm.Meta):
        model = CustomUser
        fields = ("email", "first_name", "last_name", "phone", "role", "category",
                  "educational_establishment", "workplace", "subscription_card_serial_number",
                  "email_verified", "is_active", "locations")

    def clean_email(self):
        email = normalize_email(self.cleaned_data["email"])
        if CustomUser.objects.filter(email__iexact=email).exists():
            raise ValidationError("An account with this email already exists.")
        return email

    def clean_phone(self):
        phone = normalize_phone(self.cleaned_data["phone"])
        if CustomUser.objects.filter(phone=phone).exists():
            raise ValidationError("An account with this phone already exists.")
        return phone

    def clean(self):
        cleaned = super().clean()
        if cleaned.get("role") == CustomUser.Role.AGENT:
            cleaned["category"] = None
            cleaned["email_verified"] = True
        return cleaned


class AccountChangeForm(AgentLocationsFormMixin, UserChangeForm):
    locations = forms.ModelMultipleChoiceField(
        queryset=Location.objects.filter(is_active=True), required=False,
        widget=forms.SelectMultiple(attrs={"size": 8}),
    )
    class Meta(UserChangeForm.Meta):
        model = CustomUser
        fields = ("email", "first_name", "last_name", "phone", "role", "category",
                  "educational_establishment", "workplace", "subscription_card_serial_number",
                  "email_verified", "is_active", "locations")

    def clean_email(self):
        email = normalize_email(self.cleaned_data["email"])
        if CustomUser.objects.filter(email__iexact=email).exclude(pk=self.instance.pk).exists():
            raise ValidationError("An account with this email already exists.")
        return email

    def clean_phone(self):
        phone = normalize_phone(self.cleaned_data["phone"])
        if CustomUser.objects.filter(phone=phone).exclude(pk=self.instance.pk).exists():
            raise ValidationError("An account with this phone already exists.")
        return phone


class ScopedCreationForm(AccountCreationForm):
    fixed_role = None

    def clean(self):
        cleaned = super().clean()
        cleaned["role"] = self.fixed_role
        cleaned["category"] = None if self.fixed_role == CustomUser.Role.AGENT else cleaned.get("category")
        if self.fixed_role == CustomUser.Role.AGENT:
            cleaned["email_verified"] = True
        return cleaned

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.role = self.fixed_role
        obj.is_staff = False
        obj.is_superuser = False
        if self.fixed_role == CustomUser.Role.AGENT:
            obj.category = None
            obj.email_verified = True
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class AgentCreationForm(ScopedCreationForm):
    fixed_role = CustomUser.Role.AGENT

    class Meta(AccountCreationForm.Meta):
        model = Agent


class ClientCreationForm(ScopedCreationForm):
    fixed_role = CustomUser.Role.CLIENT
    locations = None

    class Meta(AccountCreationForm.Meta):
        model = Client
        fields = tuple(field for field in AccountCreationForm.Meta.fields if field != "locations")


class AgentChangeForm(AccountChangeForm):
    class Meta(AccountChangeForm.Meta):
        model = Agent


class ClientChangeForm(AccountChangeForm):
    locations = None

    class Meta(AccountChangeForm.Meta):
        model = Client
        fields = tuple(field for field in AccountChangeForm.Meta.fields if field != "locations")


class BaseAccountAdmin(UserAdmin):
    form = AccountChangeForm
    add_form = AccountCreationForm
    ordering = ("id",)
    list_display = ("email", "first_name", "last_name", "phone", "role", "email_verified", "is_active")
    search_fields = ("email", "first_name", "last_name", "phone")
    list_filter = ("role", "is_active", "email_verified", "category")
    readonly_fields = ("last_login", "date_joined")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("first_name", "last_name", "phone", "role", "category",
                                "educational_establishment", "workplace", "subscription_card_serial_number")}),
        ("Access", {"fields": ("email_verified", "is_active")}),
        ("Activity", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"fields": ("email", "first_name", "last_name", "phone", "role", "category",
                           "educational_establishment", "workplace", "subscription_card_serial_number",
                           "email_verified", "is_active", "locations", "usable_password", "password1", "password2")}),
    )
    actions = None

    def has_delete_permission(self, request, obj=None):
        return False

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        if not request.user.is_superuser:
            queryset = queryset.exclude(is_superuser=True)
        return queryset

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and (
            obj is None or request.user.is_superuser or not obj.is_superuser)

    def has_view_permission(self, request, obj=None):
        return super().has_view_permission(request, obj) and (
            obj is None or request.user.is_superuser or not obj.is_superuser)

    def get_form(self, request, obj=None, change=False, **kwargs):
        form = super().get_form(request, obj, change=change, **kwargs)
        if not request.user.is_superuser and "role" in form.base_fields:
            form.base_fields["role"].choices = [
                (value, label) for value, label in form.base_fields["role"].choices
                if value != CustomUser.Role.ADMIN or (obj and obj.role == CustomUser.Role.ADMIN)
            ]
        return form

    def save_model(self, request, obj, form, change):
        if not request.user.is_superuser:
            if obj.is_superuser or (obj.role == CustomUser.Role.ADMIN and
                                    (not change or form.initial.get("role") != CustomUser.Role.ADMIN)):
                raise ValidationError("Only superusers may grant administrator privileges.")
        super().save_model(request, obj, form, change)


@admin.register(CustomUser)
class AccountAdmin(BaseAccountAdmin):
    def get_fieldsets(self, request, obj=None):
        sections = super().get_fieldsets(request, obj)
        if obj and obj.role == CustomUser.Role.AGENT:
            sections = (*sections, ("Agent locations", {"fields": ("locations",)}))
        if request.user.is_superuser and obj:
            return (*sections, ("Django permissions", {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")}))
        return sections


class ScopedAccountAdmin(BaseAccountAdmin):
    fixed_role = None
    list_filter = ("is_active", "email_verified")

    def get_queryset(self, request):
        return super().get_queryset(request).filter(role=self.fixed_role, is_superuser=False)

    def get_fieldsets(self, request, obj=None):
        fields = ["email", "first_name", "last_name", "phone", "is_active"]
        if self.fixed_role == CustomUser.Role.AGENT:
            fields.append("locations")
        if self.fixed_role == CustomUser.Role.CLIENT:
            fields += ["category", "educational_establishment", "workplace",
                       "subscription_card_serial_number", "email_verified"]
        if obj:
            return ((None, {"fields": ("password", *fields)}),
                    ("Activity", {"fields": ("last_login", "date_joined")}))
        return ((None, {"fields": (*fields, "password1", "password2")}),)

    def save_model(self, request, obj, form, change):
        obj.role = self.fixed_role
        obj.is_superuser = False
        obj.is_staff = False
        if self.fixed_role == CustomUser.Role.AGENT:
            obj.category = None
            obj.email_verified = True
        super().save_model(request, obj, form, change)


@admin.register(Agent)
class AgentAdmin(ScopedAccountAdmin):
    fixed_role = CustomUser.Role.AGENT
    form = AgentChangeForm
    add_form = AgentCreationForm


@admin.register(Client)
class ClientAdmin(ScopedAccountAdmin):
    fixed_role = CustomUser.Role.CLIENT
    form = ClientChangeForm
    add_form = ClientCreationForm
