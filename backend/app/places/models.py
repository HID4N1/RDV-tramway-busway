from django.core.exceptions import ValidationError
from django.db import models

from .validators import validate_latitude, validate_longitude


def clean_required_text(instance, *fields):
    errors = {}
    for field in fields:
        value = getattr(instance, field)
        if isinstance(value, str):
            value = value.strip()
            setattr(instance, field, value)
            if not value:
                errors[field] = "This field may not be blank."
    if errors:
        raise ValidationError(errors)


class Location(models.Model):
    name = models.CharField(max_length=100)
    address = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()
        clean_required_text(self, "name", "address")

    def __str__(self):
        return self.name


class MeetingPoint(models.Model):
    location = models.ForeignKey(Location, on_delete=models.PROTECT, related_name="meeting_points")
    name = models.CharField(max_length=100)
    address = models.CharField(max_length=255)
    latitude = models.FloatField(validators=[validate_latitude])
    longitude = models.FloatField(validators=[validate_longitude])
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["location", "name"], name="places_meeting_point_location_name_unique")]

    def clean(self):
        super().clean()
        clean_required_text(self, "name", "address")

    def __str__(self):
        return self.name
