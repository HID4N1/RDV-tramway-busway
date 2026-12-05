from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from utility.identifiers import normalize_email, normalize_phone
from app.places.models import Location
from .models import CustomUser


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value):
        return normalize_email(value)


class CategoryField(serializers.ChoiceField):
    public_to_database = {
        "student": CustomUser.Category.STUDENT,
        "employee": CustomUser.Category.EMPLOYEE,
    }

    def __init__(self, **kwargs):
        super().__init__(choices=[("student", "Student"), ("employee", "Employee")], **kwargs)

    def to_internal_value(self, data):
        return self.public_to_database[super().to_internal_value(data)]

    def to_representation(self, value):
        if value is None:
            return None
        return {database: public for public, database in self.public_to_database.items()}[value]


class ClientProfileSerializer(serializers.ModelSerializer):
    category = CategoryField(allow_null=True)
    role = serializers.SerializerMethodField()
    locations = serializers.SerializerMethodField()

    def get_role(self, obj):
        return CustomUser.Role(obj.role).api_value

    def get_locations(self, obj):
        return AgentLocationSerializer(obj.locations.all(), many=True).data if obj.role == CustomUser.Role.AGENT else []

    class Meta:
        model = CustomUser
        fields = (
            "id", "first_name", "last_name", "email", "phone", "role", "category",
            "educational_establishment", "workplace", "subscription_card_serial_number",
            "locations",
        )
        # This serializer only exposes the login response; no profile update route exists.
        read_only_fields = fields


class RegisterSerializer(EmailSerializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=64)
    category = CategoryField()
    educational_establishment = serializers.CharField(max_length=255, required=False, allow_blank=True)
    workplace = serializers.CharField(max_length=255, required=False, allow_blank=True)
    subscription_card_serial_number = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True, default=None,
    )
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate_phone(self, value):
        try:
            return normalize_phone(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

    def validate_subscription_card_serial_number(self, value):
        value = (value or "").strip() or None
        if value and CustomUser.objects.filter(subscription_card_serial_number=value).exists():
            raise serializers.ValidationError("An account with this card serial number already exists.")
        return value

    def validate(self, attrs):
        errors = {}
        errors.update(CustomUser.profile_errors(
            attrs["category"], attrs.get("educational_establishment"), attrs.get("workplace")
        ))
        for field in ("email", "phone"):
            if CustomUser.objects.filter(**{field: attrs[field]}).exists():
                errors[field] = ["An account with this identifier already exists."]
        try:
            validate_password(attrs["password"], CustomUser(**{
                key: value for key, value in attrs.items() if key != "password"
            }))
        except DjangoValidationError as exc:
            errors["password"] = exc.messages
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class VerifySerializer(EmailSerializer):
    verification_code = serializers.RegexField(r"^\d{6}$", max_length=6)


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=256)
    new_password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        try:
            validate_password(value, self.context.get("user"))
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class ClientProfileUpdateSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=64, required=False)
    category = CategoryField(required=False)
    educational_establishment = serializers.CharField(max_length=255, required=False, allow_blank=True)
    workplace = serializers.CharField(max_length=255, required=False, allow_blank=True)
    subscription_card_serial_number = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True,
    )

    class Meta:
        model = CustomUser
        fields = ("phone", "category", "educational_establishment", "workplace",
                  "subscription_card_serial_number")

    def validate_phone(self, value):
        try:
            value = normalize_phone(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        matches = CustomUser.objects.filter(phone=value).exclude(pk=self.instance.pk)
        if matches.exists():
            raise serializers.ValidationError("An account with this phone already exists.")
        return value

    def validate_subscription_card_serial_number(self, value):
        value = (value or "").strip() or None
        if value and CustomUser.objects.filter(
            subscription_card_serial_number=value,
        ).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("An account with this card serial number already exists.")
        return value

    def validate(self, attrs):
        errors = CustomUser.profile_errors(
            attrs.get("category", self.instance.category),
            attrs.get("educational_establishment", self.instance.educational_establishment),
            attrs.get("workplace", self.instance.workplace),
        )
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class ClientPasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
    confirm_new_password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = self.context["user"]
        errors = {}
        if not user.check_password(attrs["current_password"]):
            errors["current_password"] = ["The current password is incorrect."]
        if attrs["new_password"] != attrs["confirm_new_password"]:
            errors["confirm_new_password"] = ["The new passwords do not match."]
        if user.check_password(attrs["new_password"]):
            errors["new_password"] = ["The new password must be different from the current password."]
        try:
            validate_password(attrs["new_password"], user)
        except DjangoValidationError as exc:
            errors["new_password"] = exc.messages
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class AgentLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ("id", "name", "is_active")


class AgentSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(max_length=254)
    phone = serializers.CharField(max_length=64)
    locations = AgentLocationSerializer(many=True, read_only=True)
    location_ids = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Location.objects.filter(is_active=True), write_only=True, required=False,
    )

    class Meta:
        model = CustomUser
        fields = ("id", "first_name", "last_name", "email", "phone", "is_active", "locations", "location_ids")
        read_only_fields = ("id",)

    def validate_email(self, value):
        value = normalize_email(value)
        matches = CustomUser.objects.filter(email__iexact=value)
        if self.instance:
            matches = matches.exclude(pk=self.instance.pk)
        if matches.exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        try:
            value = normalize_phone(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        matches = CustomUser.objects.filter(phone=value)
        if self.instance:
            matches = matches.exclude(pk=self.instance.pk)
        if matches.exists():
            raise serializers.ValidationError("An account with this phone already exists.")
        return value

    def validate(self, attrs):
        for field in ("first_name", "last_name"):
            if field in attrs and not attrs[field].strip():
                raise serializers.ValidationError({field: "This field may not be blank."})
        return attrs

    def update(self, instance, validated_data):
        locations = validated_data.pop("location_ids", None)
        instance = super().update(instance, validated_data)
        if locations is not None:
            instance.locations.set(locations)
        return instance


class AgentCreateSerializer(AgentSerializer):
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    class Meta(AgentSerializer.Meta):
        fields = ("id", "first_name", "last_name", "email", "phone", "password", "locations", "location_ids")

    def validate_password(self, value):
        user = CustomUser(**{key: val for key, val in self.initial_data.items()
                             if key in ("first_name", "last_name", "email", "phone")})
        try:
            validate_password(value, user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class AgentPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        try:
            validate_password(value, self.context["user"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class ClientAdminSerializer(AgentSerializer):
    locations = None
    location_ids = None
    category = CategoryField()

    class Meta:
        model = CustomUser
        fields = ("id", "first_name", "last_name", "email", "phone", "category",
                  "educational_establishment", "workplace", "email_verified", "is_active",
                  "date_joined", "last_login")
        read_only_fields = ("id", "is_active", "date_joined", "last_login")

    def validate(self, attrs):
        super().validate(attrs)
        instance = self.instance
        errors = CustomUser.profile_errors(
            attrs.get("category", instance.category if instance else None),
            attrs.get("educational_establishment", instance.educational_establishment if instance else ""),
            attrs.get("workplace", instance.workplace if instance else ""),
        )
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def update(self, instance, validated_data):
        old_email = instance.email
        new_email = validated_data.get("email", old_email)
        if new_email != old_email and "email_verified" not in validated_data:
            validated_data["email_verified"] = False
        updated = serializers.ModelSerializer.update(self, instance, validated_data)
        if new_email != old_email:
            updated.verification_code_hash = ""
            updated.verification_expires_at = None
            updated.verification_attempts = 0
            updated.verification_sent_at = None
            updated.reset_delivery_id = None
            updated.save(update_fields=("verification_code_hash", "verification_expires_at",
                                        "verification_attempts", "verification_sent_at", "reset_delivery_id"))
            from .models import AuthEmailDelivery
            AuthEmailDelivery.objects.filter(user=updated).delete()
        if new_email != old_email or not updated.email_verified:
            from .models import AuthSession
            AuthSession.objects.filter(user=updated).delete()
        return updated


class ClientAdminCreateSerializer(ClientAdminSerializer):
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    class Meta(ClientAdminSerializer.Meta):
        fields = ClientAdminSerializer.Meta.fields + ("password",)

    validate_password = AgentCreateSerializer.validate_password
