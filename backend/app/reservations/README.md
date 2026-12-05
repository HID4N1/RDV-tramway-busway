# Reservations API (v1)

All routes require `Authorization: Bearer <access token>`. Client routes require an active client account. Admin routes require an active application admin or superuser. Existing `GET /api/v1/locations/` and `GET /api/v1/meeting-points/?location=<id>` provide active places to clients. All dates and cutoff rules use Africa/Casablanca.

## Booking flow

1. Collect personal information from `GET /api/v1/auth/profile/`. The final submission includes a snapshot of `first_name`, `last_name`, `email`, `phone`, `category` (`student` or `employee`), and optional `educational_establishment` or `workplace`. Email must match the authenticated account. The snapshot remains unchanged when the profile changes.
2. Collect `appointment_type` (`RENEWAL`, `DOCUMENT_COLLECTION`, `CARD_DELIVERY`), optional `subscription_card_serial_number`, and optional `request_image`. No other request-specific fields or mandatory images are documented in this repository. Card delivery also requires `original_collection` (a reservation ID).
3. Select `meeting_point`, `appointment_date`, and `timeslot` using availability. Submit all three steps in one `POST`.

`GET /api/v1/reservations/availability/?meeting_point=3&appointment_type=RENEWAL` returns eligible dates:

```json
{"meeting_point":3,"appointment_type":"RENEWAL","first_bookable_date":"2026-12-06","last_bookable_date":"2026-12-19","dates":["2026-12-06"]}
```

Add `&date=2026-12-06` for slots:

```json
{"meeting_point":3,"appointment_type":"RENEWAL","date":"2026-12-06","slots":[{"timeslot":7,"start_time":"10:00:00","end_time":"11:00:00","capacity":80,"remaining_capacity":79,"client_eligible":true,"bookable":true}]}
```

Availability is advisory. Creation checks the rules again in a transaction. Capacity counts BOOKED and COMPLETED appointments for the exact meeting point, date, and shared time slot. Monthly renewal eligibility counts BOOKED and COMPLETED renewal appointments in the appointment's Casablanca calendar month. CANCELLED appointments count toward neither. Collection and delivery do not use the renewal allowance.

`POST /api/v1/reservations/` requires an `Idempotency-Key` header of 1–128 printable ASCII characters. Send JSON:

```json
{"personal_information":{"first_name":"Sara","last_name":"Bennani","email":"sara@example.com","phone":"0612345678","category":"student","educational_establishment":"Hassan II University"},"appointment_type":"RENEWAL","subscription_card_serial_number":"00001234","meeting_point":3,"appointment_date":"2026-12-06","timeslot":7}
```

For an image, send `multipart/form-data` with `personal_information` as a JSON string and other fields as form values. JPEG and PNG are accepted up to 5 MiB, after decoding and verifying file contents. Image names are server generated. The file is held in private storage; the response contains only `has_request_image`, never a public URL. Owners can GET `/api/v1/reservations/{id}/image/`; admins can GET `/api/v1/admin/reservations/{id}/image/`. The private storage path may be set with `PRIVATE_RESERVATION_UPLOAD_ROOT`; keep it outside publicly served static/media directories.

Creation returns 201 with detail. An identical retry by the same client and key returns the original booking with 200. Reusing a key with a different payload returns 409 `idempotency_key_reused`. Keys are scoped to the client and reservation creation and retained with the reservation. Keep the same key and payload across network retries.

Detail example:

```json
{"id":42,"reference":"e43aa7e1-2f78-4fdc-8997-c6366801d76d","appointment_type":"RENEWAL","appointment_date":"2026-12-06","timeslot":7,"meeting_point":3,"location":1,"status":"BOOKED","assignment":"UNASSIGNED","booking_source":"PLATFORM","created_at":"2026-12-05T10:00:00Z","personal_information":{"first_name":"Sara","last_name":"Bennani","email":"sara@example.com","phone":"+212612345678","category":"student","educational_establishment":"Hassan II University","workplace":""},"subscription_card_serial_number":"00001234","original_collection":null,"cancellation_reason":"","completed_at":null,"cancelled_at":null,"processed_by":null,"updated_at":"2026-12-05T10:00:00Z","has_request_image":false}
```

`GET /api/v1/reservations/` is the client's own paginated list. `GET /api/v1/reservations/{id}/` returns only an owned reservation. List responses omit snapshots and image data. Pagination uses `?page=N`, 20 records per page, in DRF's `{count,next,previous,results}` envelope.

## Admin

`GET /api/v1/admin/reservations/` and `GET /api/v1/admin/reservations/{id}/` are read only. The list accepts `date`, `date_from`, `date_until`, `location`, `meeting_point`, `appointment_type`, `status`, `assignment`, `booking_source`, and `search`. Search matches reference, client email, or client phone. The list is paginated and omits personal snapshots and documents. Details include the snapshot. Status values are `BOOKED`, `COMPLETED`, `CANCELLED`; assignment is `UNASSIGNED` because no Mission model exists. `assignment=ASSIGNED` currently returns an empty list. Booking source is server assigned as `PLATFORM`.

Admin list rows also include `client_name` from the submitted snapshot, `location_name`, `meeting_point_name`, `timeslot_start`, and `timeslot_end` for display. Admin details include these fields plus `processed_by_name` and `original_collection_reference` when available. The private image remains available only through the authenticated admin image endpoint.

## Errors and dependencies

Validation errors use field names and stable code strings, for example `{"appointment_date":["selection_unavailable"]}` (400), `{"appointment_date":["monthly_renewal_limit"]}` (409), `{"timeslot":["capacity_exhausted"]}` (409), `{"timeslot":["duplicate_client_slot"]}` (409), `{"detail":["idempotency_key_reused"]}` (409), `{"request_image":["invalid_image"]}` (400), or `{"detail":["booking_busy_retry"]}` (409) for a SQLite write-lock race. A caller may retry `booking_busy_retry` with the same key and payload.

Card delivery requires an original collection owned by the client, but the trusted backend readiness workflow does not exist. All card-delivery creation and availability return `card_delivery_readiness_unavailable` until that workflow is available; clients cannot declare readiness. There is no Mission model, so reservations have no mission foreign key yet. Add a nullable relationship when Mission is implemented. Request-specific form fields, mandatory image rules, and a general reservation confirmation notification have not been specified or implemented. Auth-only email delivery is currently the sole notification workflow.

The database is SQLite in the current project configuration. Creation serializes booking checks with a write to the existing BookingSettings singleton; SQLite lock contention may return `booking_busy_retry`. PostgreSQL behavior has not been run locally. No status-changing API is provided; model validation enforces the allowed transition and cancellation reason rules. Processing proof and manual completion inputs need the later agent workflow.

Run from `backend/`:

```sh
uv sync --locked
uv run python manage.py migrate
uv run python manage.py check
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py test app.reservations.tests
```
