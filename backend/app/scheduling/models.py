from datetime import time, timedelta

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from app.places.models import MeetingPoint


def window_on(schedule, day, exception=None):
    """Resolve a date without booking eligibility; also used by overlap validation."""
    if day < schedule.valid_from or (schedule.valid_until and day > schedule.valid_until):
        return None
    if exception and exception.is_closed:
        return None
    if not exception and day.weekday() not in schedule.weekdays:
        return None
    return (exception.start_time_override or schedule.start_time if exception else schedule.start_time,
            exception.end_time_override or schedule.end_time if exception else schedule.end_time,
            exception.capacity_override or schedule.capacity if exception else schedule.capacity)


def check_overlaps(schedule, changed_exception=None, removed_exception=None):
    if not schedule.meeting_point_id or not schedule.valid_from:
        return
    peers = Schedule.objects.filter(meeting_point_id=schedule.meeting_point_id).exclude(pk=schedule.pk).prefetch_related("exceptions")
    own_exceptions = {e.date: e for e in schedule.exceptions.all()} if schedule.pk else {}
    if removed_exception:
        own_exceptions.pop(removed_exception.date, None)
    if changed_exception:
        own_exceptions[changed_exception.date] = changed_exception
        if changed_exception.pk:
            for day, old in list(own_exceptions.items()):
                if old.pk == changed_exception.pk and day != changed_exception.date:
                    del own_exceptions[day]
    for peer in peers:
        if not (schedule.is_active and peer.is_active):
            continue
        first = max(schedule.valid_from, peer.valid_from)
        last = min(d for d in (schedule.valid_until, peer.valid_until) if d is not None) if (schedule.valid_until or peer.valid_until) else None
        if last and first > last:
            continue
        peer_exceptions = {e.date: e for e in peer.exceptions.all()}
        exception_days = set(own_exceptions) | set(peer_exceptions)
        days = {day for day in exception_days if day >= first and (last is None or day <= last)}
        # A weekly pattern needs one unaffected occurrence per weekday. Skip only
        # dates that have exceptions, so distant exceptions cannot hide a clash.
        for offset in range(7):
            day = first + timedelta(days=offset)
            while day in exception_days:
                day += timedelta(days=7)
            if last is None or day <= last:
                days.add(day)
        for day in days:
            left = window_on(schedule, day, own_exceptions.get(day))
            right = window_on(peer, day, peer_exceptions.get(day))
            if left and right and left[0] < right[1] and right[0] < left[1]:
                raise ValidationError({"start_time": f"Window overlaps schedule {peer.pk} on {day}."})


class BookingSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    booking_horizon_days = models.PositiveIntegerField(default=14, validators=[MinValueValidator(1)])
    next_day_cutoff_time = models.TimeField(default=time(20, 0))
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


class Schedule(models.Model):
    meeting_point = models.ForeignKey(MeetingPoint, on_delete=models.PROTECT, related_name="schedules")
    weekdays = models.JSONField(default=list)
    start_time = models.TimeField()
    end_time = models.TimeField()
    capacity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    valid_from = models.DateField()
    valid_until = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()
        errors = {}
        if not isinstance(self.weekdays, list) or not self.weekdays or any(type(d) is not int or d not in range(7) for d in self.weekdays) or len(set(self.weekdays)) != len(self.weekdays):
            errors["weekdays"] = "Provide unique weekday numbers from 0 (Monday) to 6 (Sunday)."
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            errors["end_time"] = "End time must be after start time."
        if self.valid_from and self.valid_until and self.valid_until < self.valid_from:
            errors["valid_until"] = "Final date must not precede the first date."
        if self.pk and not errors:
            for exception in self.exceptions.all():
                try:
                    exception.schedule = self
                    exception.clean()
                except ValidationError as exc:
                    errors["valid_from"] = f"Existing exception {exception.pk} would become invalid: {exc}"
                    break
        if errors:
            raise ValidationError(errors)
        check_overlaps(self)

    def __str__(self):
        return f"{self.meeting_point} {self.start_time}–{self.end_time}"


class ScheduleException(models.Model):
    schedule = models.ForeignKey(Schedule, on_delete=models.PROTECT, related_name="exceptions")
    date = models.DateField()
    is_closed = models.BooleanField(default=False)
    start_time_override = models.TimeField(null=True, blank=True)
    end_time_override = models.TimeField(null=True, blank=True)
    capacity_override = models.PositiveIntegerField(null=True, blank=True, validators=[MinValueValidator(1)])
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["schedule", "date"], name="scheduling_unique_exception_date")]

    def clean(self):
        super().clean()
        errors = {}
        if self.schedule_id and self.date:
            if self.date < self.schedule.valid_from or (self.schedule.valid_until and self.date > self.schedule.valid_until):
                errors["date"] = "Date must be within schedule validity."
            if self.is_closed and any(value is not None for value in (self.start_time_override, self.end_time_override, self.capacity_override)):
                errors["is_closed"] = "A closed date cannot have overrides."
            if not self.is_closed and (self.start_time_override or self.schedule.start_time) >= (self.end_time_override or self.schedule.end_time):
                errors["end_time_override"] = "Effective end time must be after start time."
        if errors:
            raise ValidationError(errors)
        if self.pk:
            previous = type(self).objects.select_related("schedule").filter(pk=self.pk).first()
            if previous and (previous.schedule_id != self.schedule_id or previous.date != self.date):
                check_overlaps(previous.schedule, removed_exception=previous)
        if self.schedule_id and self.date:
            check_overlaps(self.schedule, self)

    def __str__(self):
        return f"{self.schedule_id} on {self.date}"
