from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm

from .models import CustomUser


class AccountCreationForm(AdminUserCreationForm):
    class Meta(AdminUserCreationForm.Meta):
        model = CustomUser
        fields = ("email",)


class AccountChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = CustomUser
        fields = "__all__"


# Only expose known profile fields. Verification codes and reset tokens stay private.
model_fields = {field.name: field for field in CustomUser._meta.fields}
profile_fields = tuple(
    name
    for name in (
        "first_name", "last_name", "phone", "category", "educational_establishment",
        "workplace", "subscription_card_serial_number",
    )
    if name in model_fields
)
verification_fields = tuple(
    name
    for name in ("is_email_verified", "email_verified", "email_verified_at")
    if name in model_fields
)
permission_fields = ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")


@admin.register(CustomUser)
class AccountAdmin(UserAdmin):
    form = AccountChangeForm
    add_form = AccountCreationForm
    ordering = ("email",)
    list_display = (
        "email", "first_name", "last_name", "category", *verification_fields,
        "is_active", "is_staff", "is_superuser",
    )
    search_fields = ("email", "first_name", "last_name", "phone")
    if "subscription_card_serial_number" in profile_fields:
        search_fields += ("subscription_card_serial_number",)
    list_filter = ("category", *verification_fields, "is_active", "is_staff", "is_superuser")
    filter_horizontal = ("groups", "user_permissions")
    readonly_fields = ("last_login", "date_joined", *(
        name for name in verification_fields if not model_fields[name].editable
    ))
    account_sections = (
        ("Profile", {"fields": profile_fields}),
        ("Access", {"fields": (*verification_fields, *permission_fields)}),
    )
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        *account_sections,
        ("Activity", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"fields": ("email", "usable_password", "password1", "password2")}),
        *account_sections,
    )

    def has_module_permission(self, request):
        return request.user.is_active and request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return self.has_module_permission(request)

    def has_add_permission(self, request):
        return self.has_module_permission(request)

    def has_change_permission(self, request, obj=None):
        return self.has_module_permission(request)

    def has_delete_permission(self, request, obj=None):
        return self.has_module_permission(request)
