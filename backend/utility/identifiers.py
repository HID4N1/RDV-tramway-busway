import re

from django.core.exceptions import ValidationError


def normalize_email(value):
    return value.strip().lower()


def normalize_phone(value):
    value = re.sub(r"[\s().-]", "", value.strip())
    if re.fullmatch(r"0[67]\d{8}", value):
        value = "+212" + value[1:]
    elif value.startswith("00212"):
        value = "+" + value[2:]
    if not re.fullmatch(r"\+212[67]\d{8}", value):
        raise ValidationError("Enter a valid Moroccan mobile number.")
    return value
