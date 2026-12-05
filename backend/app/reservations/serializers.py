from io import BytesIO

from PIL import Image, UnidentifiedImageError
from django.conf import settings
from rest_framework import serializers

from app.places.models import MeetingPoint
from app.scheduling.models import Timeslot
from .models import Reservation
from utility.identifiers import normalize_phone
from django.core.exceptions import ValidationError as DjangoValidationError


class PersonalInformationSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=64)
    category = serializers.ChoiceField(choices=("student", "employee"))
    educational_establishment = serializers.CharField(max_length=255, required=False, allow_blank=True)
    workplace = serializers.CharField(max_length=255, required=False, allow_blank=True)

    def validate_phone(self, value):
        try:
            return normalize_phone(value)
        except DjangoValidationError:
            raise serializers.ValidationError("invalid_phone") from None


class BookingSerializer(serializers.Serializer):
    personal_information = PersonalInformationSerializer()
    appointment_type = serializers.ChoiceField(choices=Reservation.Type.choices)
    subscription_card_serial_number = serializers.CharField(max_length=255, required=False, allow_blank=True, allow_null=True)
    request_image = serializers.FileField(required=False, allow_empty_file=False)
    meeting_point = serializers.PrimaryKeyRelatedField(queryset=MeetingPoint.objects.all())
    appointment_date = serializers.DateField()
    timeslot = serializers.PrimaryKeyRelatedField(queryset=Timeslot.objects.all())
    original_collection = serializers.PrimaryKeyRelatedField(queryset=Reservation.objects.all(), required=False)

    def validate_request_image(self, file):
        if file.size > settings.RESERVATION_IMAGE_MAX_BYTES:
            raise serializers.ValidationError("image_too_large")
        try:
            data = file.read()
            image = Image.open(BytesIO(data))
            image.verify()
            if image.format not in ("JPEG", "PNG"):
                raise ValueError("unsupported")
        except (UnidentifiedImageError, OSError, ValueError):
            raise serializers.ValidationError("invalid_image") from None
        finally:
            file.seek(0)
        from uuid import uuid4
        file.name = f"{uuid4().hex}.{'jpg' if image.format == 'JPEG' else 'png'}"
        return file

    def validate(self, attrs):
        personal = attrs["personal_information"]
        client = self.context["client"]
        if personal["email"].lower() != client.email.lower():
            raise serializers.ValidationError({"personal_information": {"email": ["must_match_account"]}})
        if personal["category"] == "student" and personal.get("workplace"):
            raise serializers.ValidationError({"personal_information": {"workplace": ["not_applicable"]}})
        if personal["category"] == "employee" and personal.get("educational_establishment"):
            raise serializers.ValidationError({"personal_information": {"educational_establishment": ["not_applicable"]}})
        personal.setdefault("educational_establishment", "")
        personal.setdefault("workplace", "")
        if attrs["appointment_type"] == Reservation.Type.CARD_DELIVERY:
            if "original_collection" not in attrs:
                raise serializers.ValidationError({"original_collection": ["required_for_card_delivery"]})
            original = attrs["original_collection"]
            if original.client_id != self.context["client"].pk or original.appointment_type != Reservation.Type.DOCUMENT_COLLECTION:
                raise serializers.ValidationError({"original_collection": ["ineligible_collection"]})
        elif "original_collection" in attrs:
            raise serializers.ValidationError({"original_collection": ["only_for_card_delivery"]})
        attrs["subscription_card_serial_number"] = (attrs.get("subscription_card_serial_number") or "").strip() or None
        return attrs


class ReservationListSerializer(serializers.ModelSerializer):
    assignment = serializers.CharField(read_only=True)
    location = serializers.IntegerField(source="meeting_point.location_id", read_only=True)

    class Meta:
        model = Reservation
        fields = ("id", "reference", "appointment_type", "appointment_date", "timeslot", "meeting_point",
                  "location", "status", "assignment", "booking_source", "created_at")


class ReservationDetailSerializer(ReservationListSerializer):
    class Meta:
        model = Reservation
        fields = ReservationListSerializer.Meta.fields + (
            "personal_information", "subscription_card_serial_number", "original_collection",
            "cancellation_reason", "completed_at", "cancelled_at", "processed_by", "updated_at", "has_request_image")

    has_request_image = serializers.SerializerMethodField()

    def get_has_request_image(self, obj):
        return bool(obj.request_image)


class AdminReservationListSerializer(ReservationListSerializer):
    client_name = serializers.SerializerMethodField()
    location_name = serializers.CharField(source="meeting_point.location.name", read_only=True)
    meeting_point_name = serializers.CharField(source="meeting_point.name", read_only=True)
    timeslot_start = serializers.TimeField(source="timeslot.start_time", read_only=True)
    timeslot_end = serializers.TimeField(source="timeslot.end_time", read_only=True)

    class Meta:
        model = Reservation
        fields = ReservationListSerializer.Meta.fields + (
            "client_name", "location_name", "meeting_point_name", "timeslot_start", "timeslot_end")

    def get_client_name(self, obj):
        personal = obj.personal_information or {}
        return " ".join(filter(None, (personal.get("first_name"), personal.get("last_name"))))


class AdminReservationDetailSerializer(ReservationDetailSerializer, AdminReservationListSerializer):
    processed_by_name = serializers.SerializerMethodField()
    original_collection_reference = serializers.CharField(source="original_collection.reference", read_only=True)

    class Meta:
        model = Reservation
        fields = ReservationDetailSerializer.Meta.fields + AdminReservationListSerializer.Meta.fields[len(ReservationListSerializer.Meta.fields):] + (
            "processed_by_name", "original_collection_reference")

    def get_processed_by_name(self, obj):
        if not obj.processed_by:
            return None
        return " ".join(filter(None, (obj.processed_by.first_name, obj.processed_by.last_name))) or obj.processed_by.email
