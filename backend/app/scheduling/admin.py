from django.contrib import admin

from .models import BlockedDate, BookingSettings, Timeslot


@admin.register(BookingSettings)
class BookingSettingsAdmin(admin.ModelAdmin):
    list_display = ("booking_horizon_days", "next_day_cutoff_time", "max_reservations", "updated_at")
    readonly_fields = ("updated_at",)

    def has_add_permission(self, request):
        return super().has_add_permission(request) and not BookingSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Timeslot)
class TimeslotAdmin(admin.ModelAdmin):
    list_display = ("start_time", "end_time", "is_active")
    list_filter = ("is_active",)
    readonly_fields = ("created_at", "updated_at")

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(BlockedDate)
class BlockedDateAdmin(admin.ModelAdmin):
    list_display = ("date", "reason")
    readonly_fields = ("created_at", "updated_at")
