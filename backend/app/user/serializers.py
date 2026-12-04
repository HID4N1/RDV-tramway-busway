from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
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

    def get_fields(self):
        fields = super().get_fields()
        if isinstance(self.instance, CustomUser):
            fields["location_ids"].child_relation.queryset = Location.objects.filter(
                Q(is_active=True) | Q(agents__id=self.instance.pk)
            ).distinct()
        return fields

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


class AdminClientSerializer(AgentSerializer):
    category = CategoryField()

    def get_fields(self):
        return serializers.ModelSerializer.get_fields(self)

    class Meta:
        model = CustomUser
        fields = ("id", "first_name", "last_name", "email", "phone", "category",
                  "educational_establishment", "workplace", "email_verified", "is_active",
                  "date_joined", "last_login")
        read_only_fields = ("id", "is_active", "date_joined", "last_login")

    def validate(self, attrs):
        attrs = super().validate(attrs)
        category = attrs.get("category", getattr(self.instance, "category", None))
        school = attrs.get("educational_establishment", getattr(self.instance, "educational_establishment", ""))
        workplace = attrs.get("workplace", getattr(self.instance, "workplace", ""))
        errors = CustomUser.profile_errors(category, school, workplace)
        if errors:
            raise serializers.ValidationError(errors)
        if self.instance and "email" in attrs and attrs["email"] != self.instance.email:
            # A changed address needs a fresh verification decision. Old codes cannot verify it.
            attrs.setdefault("email_verified", False)
        return attrs

    def update(self, instance, validated_data):
        email_changed = "email" in validated_data and validated_data["email"] != instance.email
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if email_changed or validated_data.get("email_verified") is True:
            instance.verification_code_hash = ""
            instance.verification_expires_at = None
            instance.verification_attempts = 0
            instance.verification_sent_at = None
        instance.save()
        return instance


class AdminClientCreateSerializer(AdminClientSerializer):
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
    email_verified = serializers.BooleanField(required=False, default=False)

    class Meta(AdminClientSerializer.Meta):
        fields = AdminClientSerializer.Meta.fields + ("password",)

    def validate_password(self, value):
        user = CustomUser(**{key: self.initial_data[key] for key in
                             ("first_name", "last_name", "email", "phone") if key in self.initial_data})
        try:
            validate_password(value, user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value
