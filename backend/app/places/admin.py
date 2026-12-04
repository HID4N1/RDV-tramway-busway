from django.contrib import admin
from django.utils import timezone

from .models import Location, MeetingPoint


class NoDeleteAdmin(admin.ModelAdmin):
    readonly_fields = ("created_at", "updated_at")
    actions = ("activate", "deactivate")

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Activate selected records")
    def activate(self, request, queryset):
        queryset.update(is_active=True, updated_at=timezone.now())

    @admin.action(description="Deactivate selected records")
    def deactivate(self, request, queryset):
        queryset.update(is_active=False, updated_at=timezone.now())


@admin.register(Location)
class LocationAdmin(NoDeleteAdmin):
    list_display = ("name", "address", "is_active", "updated_at")
    list_filter = ("is_active",)
    search_fields = ("name", "address")


@admin.register(MeetingPoint)
class MeetingPointAdmin(NoDeleteAdmin):
    list_display = ("name", "location", "address", "is_active", "updated_at")
    list_filter = ("is_active", "location")
    search_fields = ("name", "address")
    autocomplete_fields = ("location",)
    list_select_related = ("location",)
