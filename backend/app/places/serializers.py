from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import serializers

from .models import Location, MeetingPoint


class ValidatedModelSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        instance = self.instance or self.Meta.model()
        for field, value in attrs.items():
            setattr(instance, field, value)
        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            errors = exc.message_dict
            if "__all__" in errors and isinstance(instance, MeetingPoint):
                errors["name"] = ["A meeting point with this name already exists at this location."]
                del errors["__all__"]
            raise serializers.ValidationError(errors) from exc
        return attrs

    def create(self, validated_data):
        try:
            return super().create(validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError({"name": ["A meeting point with this name already exists at this location."]}) from exc

    def update(self, instance, validated_data):
        try:
            return super().update(instance, validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError({"name": ["A meeting point with this name already exists at this location."]}) from exc


class LocationSerializer(ValidatedModelSerializer):
    class Meta:
        model = Location
        fields = ("id", "name", "address", "description", "is_active", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class MeetingPointSerializer(ValidatedModelSerializer):
    location_name = serializers.CharField(source="location.name", read_only=True)

    def validate(self, attrs):
        if self.instance is None and "location" in attrs and not attrs["location"].is_active:
            raise serializers.ValidationError({"location": ["Select an active location."]})
        return super().validate(attrs)

    class Meta:
        model = MeetingPoint
        fields = ("id", "location", "location_name", "name", "address", "latitude",
                  "longitude", "description", "is_active", "created_at", "updated_at")
        read_only_fields = ("id", "location_name", "created_at", "updated_at")
        validators = []
