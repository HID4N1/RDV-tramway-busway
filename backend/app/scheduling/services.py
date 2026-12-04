from datetime import timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from .models import BookingSettings, Schedule, window_on

CASABLANCA = ZoneInfo("Africa/Casablanca")


def booking_dates(now=None, settings=None):
    """Return the first and last eligible local dates, inclusive."""
    local_now = (now or timezone.now()).astimezone(CASABLANCA)
    settings = settings or BookingSettings.current()
    first = local_now.date() + timedelta(days=2 if local_now.time().replace(tzinfo=None) >= settings.next_day_cutoff_time else 1)
    last = local_now.date() + timedelta(days=settings.booking_horizon_days)
    return first, last


def effective_occurrence(schedule, day, now=None, settings=None, exceptions=None):
    """Reusable eligibility check for future reservation creation."""
    first, last = booking_dates(now, settings)
    if not first <= day <= last or not schedule.is_active:
        return None
    point = schedule.meeting_point
    if not point.is_active or not point.location.is_active:
        return None
    exception = exceptions.get(day) if exceptions is not None else schedule.exceptions.filter(date=day).first()
    window = window_on(schedule, day, exception)
    if window is None:
        return None
    return {
        "reference": f"{schedule.pk}:{day.isoformat()}", "date": day,
        "start_time": window[0], "end_time": window[1], "capacity": window[2],
        "schedule": schedule.pk, "meeting_point": point.pk, "location": point.location_id,
    }


def list_availability(start, end, queryset=None, now=None, settings=None):
    if queryset is None:
        queryset = Schedule.objects.all()
    schedules = queryset.select_related("meeting_point__location").prefetch_related("exceptions").order_by("id")
    result = []
    for schedule in schedules:
        exceptions = {e.date: e for e in schedule.exceptions.all()}
        day = start
        while day <= end:
            occurrence = effective_occurrence(schedule, day, now, settings, exceptions)
            if occurrence:
                result.append(occurrence)
            day += timedelta(days=1)
    return sorted(result, key=lambda item: (item["date"], item["start_time"], item["schedule"]))
