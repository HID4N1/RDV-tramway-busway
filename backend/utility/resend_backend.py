from anymail.backends.resend import EmailBackend as ResendEmailBackend


class EmailBackend(ResendEmailBackend):
    """Put Resend idempotency on the HTTP request, not MIME headers."""

    def build_message_payload(self, message, defaults):
        payload = super().build_message_payload(message, defaults)
        key = getattr(message, "idempotency_key", None)
        if key:
            payload.headers["Idempotency-Key"] = key
        return payload
