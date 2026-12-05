import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateReservationStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=settings.PRIVATE_RESERVATION_UPLOAD_ROOT, base_url=None)


private_storage = PrivateReservationStorage()


class Reservation(models.Model):
    class Type(models.TextChoices):
        RENEWAL = "RENEWAL", "Renewal"
        DOCUMENT_COLLECTION = "DOCUMENT_COLLECTION", "Document collection"
        CARD_DELIVERY = "CARD_DELIVERY", "Card delivery"

    class Status(models.TextChoices):
        BOOKED = "BOOKED", "Booked"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    class Source(models.TextChoices):
        PLATFORM = "PLATFORM", "Platform"

    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    client = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="reservations")
    personal_information = models.JSONField()
    appointment_type = models.CharField(max_length=32, choices=Type.choices)
    subscription_card_serial_number = models.CharField(max_length=255, null=True, blank=True)
    request_image = models.FileField(upload_to="requests/%Y/%m/", storage=private_storage, null=True, blank=True)
    meeting_point = models.ForeignKey("places.MeetingPoint", on_delete=models.PROTECT)
    appointment_date = models.DateField()
    timeslot = models.ForeignKey("scheduling.Timeslot", on_delete=models.PROTECT)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.BOOKED)
    cancellation_reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    processed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
                                     related_name="processed_reservations")
    booking_source = models.CharField(max_length=16, choices=Source.choices, default=Source.PLATFORM)
    original_collection = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True,
                                            related_name="delivery_reservations")

    class Meta:
        indexes = [
            models.Index(fields=["meeting_point", "appointment_date", "timeslot", "status"], name="reservation_capacity_idx"),
            models.Index(fields=["client", "appointment_date", "appointment_type", "status"], name="reservation_month_idx"),
            models.Index(fields=["appointment_date", "id"], name="reservation_admin_date_idx"),
        ]
        constraints = [
            models.UniqueConstraint(fields=["client", "appointment_date", "timeslot"],
                                    condition=Q(status__in=["BOOKED", "COMPLETED"]), name="reservation_unique_client_slot"),
            models.UniqueConstraint(fields=["original_collection"],
                                    condition=Q(appointment_type="CARD_DELIVERY", status__in=["BOOKED", "COMPLETED"]),
                                    name="reservation_unique_active_delivery"),
            models.CheckConstraint(condition=(Q(status="CANCELLED") & ~Q(cancellation_reason="") |
                                              Q(status__in=["BOOKED", "COMPLETED"]) & Q(cancellation_reason="")),
                                   name="reservation_cancellation_reason"),
            models.CheckConstraint(condition=(Q(appointment_type="CARD_DELIVERY") & Q(original_collection__isnull=False) |
                                              ~Q(appointment_type="CARD_DELIVERY") & Q(original_collection__isnull=True)),
                                   name="reservation_delivery_collection"),
        ]

    @property
    def assignment(self):
        return "UNASSIGNED"

    def clean(self):
        super().clean()
        if self.appointment_type == self.Type.CARD_DELIVERY and not self.original_collection_id:
            raise ValidationError({"original_collection": "Card delivery requires an original collection."})
        if self.appointment_type != self.Type.CARD_DELIVERY and self.original_collection_id:
            raise ValidationError({"original_collection": "Only card delivery can reference a collection."})
        if self.status == self.Status.CANCELLED and not self.cancellation_reason.strip():
            raise ValidationError({"cancellation_reason": "A cancellation reason is required."})
        if self.status != self.Status.CANCELLED and self.cancellation_reason:
            raise ValidationError({"cancellation_reason": "Only cancelled reservations have a reason."})
        if self.pk:
            old = type(self).objects.get(pk=self.pk)
            if old.status != self.status and (old.status != self.Status.BOOKED or self.status not in
                                              (self.Status.COMPLETED, self.Status.CANCELLED)):
                raise ValidationError({"status": "This status transition is not allowed."})
            if old.status != self.Status.BOOKED and old.status == self.status:
                immutable = ("client_id", "appointment_type", "appointment_date", "timeslot_id", "meeting_point_id")
                if any(getattr(old, field) != getattr(self, field) for field in immutable):
                    raise ValidationError({"status": "Final reservations cannot be changed."})

    def save(self, *args, **kwargs):
        self.full_clean()
        if self.pk:
            old_status = type(self).objects.only("status").get(pk=self.pk).status
            if old_status != self.status:
                if self.status == self.Status.COMPLETED:
                    self.completed_at = timezone.now()
                elif self.status == self.Status.CANCELLED:
                    self.cancelled_at = timezone.now()
        super().save(*args, **kwargs)


class ReservationIdempotency(models.Model):
    client = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    key = models.CharField(max_length=128)
    payload_hash = models.CharField(max_length=64)
    reservation = models.OneToOneField(Reservation, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["client", "key"], name="reservation_idempotency_client_key")]
