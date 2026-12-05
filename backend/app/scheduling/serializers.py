from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import serializers

from .models import BlockedDate, BookingSettings, Timeslot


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
        fields = ("booking_horizon_days", "next_day_cutoff_time", "max_reservations", "updated_at")
        read_only_fields = ("updated_at",)


class TimeslotSerializer(CleanModelSerializer):
    class Meta:
        model = Timeslot
        fields = ("id", "start_time", "end_time", "is_active", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class BlockedDateSerializer(CleanModelSerializer):
    class Meta:
        model = BlockedDate
        fields = ("id", "date", "reason", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
