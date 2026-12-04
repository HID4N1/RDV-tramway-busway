from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import serializers

from .models import BookingSettings, Schedule, ScheduleException


class CleanModelSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        instance = self.instance or self.Meta.model()
        for field, value in attrs.items():
            setattr(instance, field, value)
        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else {"detail": exc.messages}) from exc
        return attrs

    def create(self, validated_data):
        try:
            return super().create(validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError({"detail": "Conflicting record."}) from exc


class BookingSettingsSerializer(CleanModelSerializer):
    class Meta:
        model = BookingSettings
        fields = ("booking_horizon_days", "next_day_cutoff_time", "updated_at")
        read_only_fields = ("updated_at",)


class ScheduleSerializer(CleanModelSerializer):
    class Meta:
        model = Schedule
        fields = ("id", "meeting_point", "weekdays", "start_time", "end_time", "capacity",
                  "valid_from", "valid_until", "is_active", "created_at", "updated_at")
        read_only_fields = ("id", "is_active", "created_at", "updated_at")


class ScheduleExceptionSerializer(CleanModelSerializer):
    class Meta:
        model = ScheduleException
        fields = ("id", "schedule", "date", "is_closed", "start_time_override", "end_time_override",
                  "capacity_override", "reason", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        validators = []
