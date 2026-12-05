from datetime import time

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class BookingSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    booking_horizon_days = models.PositiveIntegerField(default=14, validators=[MinValueValidator(1)])
    next_day_cutoff_time = models.TimeField(default=time(20, 0))
    max_reservations = models.PositiveIntegerField(default=80, validators=[MinValueValidator(1)])
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(id=1), name="scheduling_single_settings_id")]

    def clean(self):
        if self.pk != 1:
            raise ValidationError({"id": "Only the global settings record is allowed."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Booking settings cannot be deleted.")

    @classmethod
    def current(cls):
        return cls.objects.get_or_create(pk=1)[0]

    def __str__(self):
        return "Global booking settings"


class Timeslot(models.Model):
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_time", "end_time", "id"]
        constraints = [models.UniqueConstraint(fields=["start_time", "end_time"], name="scheduling_unique_timeslot")]

    def clean(self):
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValidationError({"end_time": "End time must be after start time."})

    def __str__(self):
        return f"{self.start_time}–{self.end_time}"


class BlockedDate(models.Model):
    date = models.DateField(unique=True)
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date"]

    def __str__(self):
        return str(self.date)
