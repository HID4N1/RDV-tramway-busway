from django.contrib import admin
from django.core.exceptions import ValidationError

from .models import BookingSettings, Schedule, ScheduleException, check_overlaps


@admin.register(BookingSettings)
class BookingSettingsAdmin(admin.ModelAdmin):
    list_display = ("booking_horizon_days", "next_day_cutoff_time", "updated_at")
    readonly_fields = ("updated_at",)

    def has_add_permission(self, request):
        return super().has_add_permission(request) and not BookingSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Schedule)
class ScheduleAdmin(admin.ModelAdmin):
    list_display = ("meeting_point", "start_time", "end_time", "capacity", "valid_from", "valid_until", "is_active")
    list_filter = ("is_active", "meeting_point__location", "meeting_point")
    search_fields = ("meeting_point__name", "meeting_point__location__name")
    autocomplete_fields = ("meeting_point",)
    readonly_fields = ("created_at", "updated_at")
    list_select_related = ("meeting_point__location",)

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ScheduleException)
class ScheduleExceptionAdmin(admin.ModelAdmin):
    list_display = ("schedule", "date", "is_closed", "start_time_override", "end_time_override", "capacity_override")
    list_filter = ("is_closed", "date")
    search_fields = ("schedule__meeting_point__name", "reason")
    autocomplete_fields = ("schedule",)
    readonly_fields = ("created_at", "updated_at")
    list_select_related = ("schedule__meeting_point",)

    def delete_model(self, request, obj):
        check_overlaps(obj.schedule, removed_exception=obj)
        super().delete_model(request, obj)

    def delete_queryset(self, request, queryset):
        for obj in queryset:
            self.delete_model(request, obj)
