# RDVTRAMWAYBUSWAY accounts API

Django 5.2, Django REST Framework, Simple JWT, uv, and SQLite.

## Agent management

Authenticated active application `admin` users and superusers can manage agents.
Application admins receive Django staff access and narrowly scoped Users, Agents,
and Clients permissions through the `RDV Account Administrators` group. Run
`uv run python manage.py migrate` to add the agent role, case-insensitive email
uniqueness, proxy admin entries, group permissions, and location assignments. Existing account rows and
password hashes remain in the same user table.

| Method | Path | Request fields |
| --- | --- | --- |
| POST | `/api/v1/auth/agents/` | `first_name`, `last_name`, `email`, `phone`, `password`, optional `location_ids` |
| GET | `/api/v1/auth/agents/` | Query: `page`, `search`, `is_active=true\|false`, `location_id`, `assigned=true\|false` |
| GET | `/api/v1/auth/agents/{id}/` | None |
| PATCH, PUT | `/api/v1/auth/agents/{id}/` | Any of `first_name`, `last_name`, `email`, `phone`, `location_ids` |
| PATCH | `/api/v1/auth/agents/{id}/activation/` | `is_active` boolean |
| POST | `/api/v1/auth/agents/{id}/password/` | `password` |

Agent creation verifies the account for login without sending email. Passwords
are set by administrators. The public forgot/reset routes only operate on clients.
Agent lists have 20 records per page, ordered by ID. All agent routes reject
DELETE. Deactivation, password changes, and role changes revoke issued access
sessions, including tokens held when an agent is later reactivated. This API
issues access tokens only; it has no refresh endpoint or refresh tokens.

`location_ids` is a list of active Location IDs. Omit it to leave a new agent
unassigned or preserve existing assignments on update. Supply `[]` to clear them;
a supplied nonempty list replaces them. Duplicate IDs create one assignment.
Both PATCH and PUT follow the existing partial-update convention. Agent list,
detail, create, and current-user responses include `locations`, an array of
`{"id": 1, "name": "Central", "is_active": true}` objects. An assigned location
remains visible with `is_active: false` after deactivation. For example:

```json
{"first_name":"Sam","last_name":"Agent","email":"sam@example.com","phone":"0612345678","password":"Strong-Pass-932!","location_ids":[1,2]}
```

`GET /api/v1/auth/agents/?location_id=1&assigned=true` returns agents assigned
to Location 1. `assigned=false` returns agents with no locations.

## Client management

Authenticated active application admins and superusers can manage client accounts
through `/api/v1/auth/clients/`. GET lists 20 clients per page and accepts `page`,
`search`, `category=student|employee`, `is_active=true|false`, and
`email_verified=true|false`. POST creates an active client with `first_name`,
`last_name`, `email`, `phone`, `category`, `password`, optional
`educational_establishment` or `workplace`, and optional `email_verified`.
GET and PATCH on `/api/v1/auth/clients/{id}/` read and edit the same profile
fields. PATCH `/api/v1/auth/clients/{id}/activation/` accepts `is_active`;
POST `/api/v1/auth/clients/{id}/password/` accepts `password`. Changing a client
email resets verification unless the new address is explicitly marked verified.
Password changes and deactivation revoke active sessions. Client routes reject
DELETE and cannot access agent or admin accounts.

In Django admin, Users contains all accounts, Agents contains only agents, and
Clients contains only clients. All three sections edit the same user records and
use deactivation instead of deletion. Non-superuser administrators cannot edit
superusers or grant administrator roles or arbitrary Django permissions.
Run all commands from this directory. Python 3.13 or later is required.

## Local setup

The project and initial migration are already created. Install the locked dependencies and start the API. Copy `.env.example` to `.env`, then set `DJANGO_SECRET_KEY` to a unique key. Generate one with `uv run python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"`. The `.env` file is ignored by Git.

```sh
uv sync --locked
cp .env.example .env
uv run python manage.py migrate
uv run python manage.py runserver
```

SQLite uses `backend/db.sqlite3`. Auth emails are queued after the database transaction commits. Run the email worker in a separate terminal:

```sh
uv run python manage.py qcluster
```

Development routes all application emails to Resend's `delivered@resend.dev` test inbox. Codes and reset links never appear in API responses. Automated tests never call Resend.

Configuration environment variables:

| Variable | Local default |
| --- | --- |
| `FRONTEND_BASE_URL` | `http://localhost:3000` |
| `DJANGO_SECRET_KEY` | Required in `.env` or the process environment |
| `DEBUG` | `true` in the local `.env.example` |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` |
| `RESEND_API_KEY` | Required server-side Resend API key |
| `EMAIL_FROM` | Sender mapped to Django's `DEFAULT_FROM_EMAIL` |
| `DEV_EMAIL_OVERRIDE` | Must be `delivered@resend.dev` when `DEBUG=true`; empty in production |

Production requires a private key of at least 50 characters, explicit hosts,
a sender on a domain verified in Resend, and an HTTPS `FRONTEND_BASE_URL`. Configure the
deployment environment with those values. Values in `backend/.env` take precedence
over process environment variables when the file exists. The tracked `.env.prod`
is a template and is not loaded automatically. Keep actual production secrets in
an untracked `.env` or the deployment environment. Configure the
Resend API key through server-side settings. `onboarding@resend.dev` is for
development only. Django Q2 uses the existing database as its persistent broker;
run `qcluster` alongside the API. The queue carries delivery IDs. Short-lived
delivery records hold fixed email payloads and are removed when accepted,
skipped, or exhausted. Resend idempotency keys expire after 24 hours; the
10-minute auth challenge bounds retries. API success responses indicate that
a send was requested, not confirmed delivery. Configure
TLS termination, trusted proxy headers, HTTPS redirects, and HSTS after the
deployment topology and domains are decided. The default in-process throttle
cache is not shared across workers; use a shared cache and configure the trusted
client IP path before public launch. Never trust caller-supplied forwarded IP headers.

## Endpoints

The public authentication endpoints accept POST requests with `Content-Type: application/json`.
There is no refresh token. The private `/api/v1/auth/session/` route validates
the current bearer token with GET and revokes it with POST.

### Register: POST /api/v1/auth/register/

```json
{
  "first_name": "Sara",
  "last_name": "Bennani",
  "email": "sara@example.com",
  "phone": "0612345678",
  "category": "student",
  "educational_establishment": "Hassan II University",
  "subscription_card_serial_number": "00001234",
  "password": "Initial-Strong-Pass-932!"
}
```

Employee registration on the same endpoint:

```json
{
  "first_name": "Omar",
  "last_name": "Amrani",
  "email": "omar@example.com",
  "phone": "+212712345678",
  "category": "employee",
  "workplace": "Example Company",
  "password": "Initial-Strong-Pass-932!"
}
```

Returns HTTP 201 and a message. Categories are `student` and `employee`.
Both organization fields are optional. A student may supply `educational_establishment`,
and an employee may supply `workplace`. A nonblank organization for the other
category returns a field-specific HTTP 400 error.

`subscription_card_serial_number` is optional text entered by the client from their
physical card. Surrounding whitespace is trimmed, leading zeros are preserved,
and omitted, null, or blank values are stored as NULL. Supplied serials are unique.
First name, last name, email, phone, password, and category are required at registration.
Passwords are validated by Django, hashed, and never returned.

Clients can retrieve their profile with `GET /api/v1/auth/profile/` and update it
with `PATCH /api/v1/auth/profile/`. The endpoint accepts only `phone`, `category`,
the applicable `educational_establishment` or `workplace`, and
`subscription_card_serial_number`. First name, last name, and email remain fixed
from the client's side. Phone numbers are normalized and must be unique; a card
serial remains optional, unique, trimmed, and preserves leading zeros.

Clients can change their password with `POST /api/v1/auth/change-password/` by
providing `current_password`, `new_password`, and `confirm_new_password`. The
current password is checked and Django's configured password validators apply.
A successful change revokes all active sessions, so the client must sign in
again with the new password.
Public registration never grants staff or superuser privileges. A pending account
has `email_verified=false`; login requires both a verified email and `is_active=true`.
Public registration always assigns application role `client`, regardless of any
privileged fields in the request. `createsuperuser` assigns application role `admin`,
activates and verifies the account, and sets Django staff and superuser flags.
Django superusers can assign `client`, `admin`, `supervisor`, or `agent` in Django admin.
Application `admin` users receive staff status and account-management permissions;
other non-superuser roles do not.
Clients require a student or employee category; admins and supervisors may omit it.

Emails are trimmed and lowercased. Moroccan mobile numbers are stored in
`+2126XXXXXXXX` or `+2127XXXXXXXX` form. Local numbers, the `+212` prefix, and
the `00212` prefix are accepted; spaces, parentheses, dots, and hyphens are removed.
Email and phone each have a database unique constraint. Pending accounts also
reserve their identifiers.

Confirm the email on the same endpoint with the six-digit code from the email:

```json
{
  "email": "sara@example.com",
  "verification_code": "123456"
}
```

Returns HTTP 200 on success. Codes are hashed in the database, expire after
10 minutes, allow at most five attempts, and are cleared after successful use.
Invalid, expired, exhausted, and reused codes return HTTP 400. To resend a code:

```json
{"email": "sara@example.com", "action": "resend"}
```

An eligible active, unverified account receives a new code after a 60-second
cooldown measured from the initial send or last successful resend. The new code
replaces the old one, lasts 10 minutes, and allows five attempts. Expired or
exhausted codes can be replaced. A well-formed resend returns HTTP 200 with
`{"detail": "If the account is eligible, a verification email has been sent."}`
even for unknown, verified, or inactive addresses. Mail failures return HTTP 503.

### Login: POST /api/v1/auth/login/

```json
{
  "identifier": "sara@example.com",
  "password": "Initial-Strong-Pass-932!"
}
```

The identifier may also be `0612345678` or `+212612345678`.
Returns HTTP 200 with `access` and a `user` object containing
`id`, `first_name`, `last_name`, `email`, `phone`, `role`, `category`,
`educational_establishment`, `workplace`, and `subscription_card_serial_number`.
The public role is `client`, `admin`, `supervisor`, or `agent`; the category is `student`,
`employee`, or null for a privileged account without one. Database integers are
never exposed. All four roles use this login endpoint.

```json
{"access": "<15-minute JWT>", "user": {"id": 1, "first_name": "Sara", "last_name": "Bennani", "email": "sara@example.com", "phone": "+212612345678", "role": "client", "category": "student", "educational_establishment": "Hassan II University", "workplace": "", "subscription_card_serial_number": "00001234"}}
```
The access token lasts 15 minutes. No refresh token is issued.
Invalid credentials, pending accounts, and inactive accounts return HTTP 401.
JWT authentication checks password changes and the server-side session record.
Logout revokes one session; password reset, admin password changes, deactivation,
and role changes revoke all sessions for that account.
Role and active/verified status are checked against the current database row.

### Forgot password: POST /api/v1/auth/forgot-password/

```json
{
  "email": "sara@example.com"
}
```

Returns the same HTTP 200 message whether the account is unknown, pending,
inactive, or eligible. Only active, verified accounts with usable passwords
receive email. The link is built as
`FRONTEND_BASE_URL/reset-password?uid=...&token=...`.
Malformed input still returns HTTP 400.

### Reset password: GET and POST /api/v1/auth/reset-password/

GET with the emailed `uid` and `token` query parameters validates the link and
returns the account holder's first and last name for the reset page. Invalid or
expired links return HTTP 400.

```json
{
  "uid": "MQ",
  "token": "replace-with-token-from-email-link",
  "new_password": "Replacement-Strong-Pass-824!"
}
```

Copy `uid` and `token` from the emailed link. Django's built-in token generator
sets a 10-minute expiry. A successful password update invalidates previously
issued reset tokens. Tokens for inactive or unverified accounts are rejected.
Django's configured password validators apply to registration and reset,
including checks against the user's attributes.

Returns HTTP 200 on success and HTTP 400 for invalid input, invalid or expired
tokens, reused tokens, or rejected passwords. The old password stops working.

## Throttling

All auth routes share a DRF throttle of 20 requests per minute per client IP.
Excess requests receive HTTP 429. The default local-memory cache suits local
development; multiple production workers need a shared cache for consistent
throttling. Verification also has a persistent per-account attempt limit.

## Structure and verification

- `config/`: settings and root URLs.
- `app/user/`: account model, manager, serializers, four views and routes, migrations, and the `tests/` package.
- `utility/`: shared identifier normalization.

Run:

```sh
uv run python manage.py migrate
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py check
uv run python manage.py test app.user.tests
```

Tests use an isolated database and in-memory email backend. They cover the complete
registration, verification, email/phone login, and password-reset flow; normalized
duplicates and database uniqueness; privilege rejection; verification expiry,
attempt limits and reuse; reset expiry and reuse; old-password rejection; inactive
accounts; generic reset responses; password validation; and request throttling.


## Existing database migration

The applied `0001_initial` is preserved. `0002_client_profile` first checks all
existing categories and aborts with account IDs and unexpected values before
changing any data if it finds an unsupported value (including a blank client category).
Correct the reported records intentionally and rerun `migrate`.
It then fills a temporary integer field before replacing the original category:

| Previous category | New stored category | Public API |
| --- | --- | --- |
| `student` | `1` (Student) | `student` |
| `employee` | `2` (Employee) | `employee` |
| Empty staff/superuser category | `NULL` | `null` |

A database check constraint permits only 1 and 2, or NULL for application admins
and supervisors after migration `0003`.
Django model forms expose the category choices as a dropdown. Existing accounts,
password hashes, and verification state are retained. Do not delete or recreate
`db.sqlite3`. All four routes now use `/api/v1/auth/`; the previous unversioned
routes return 404. Password-reset emails continue to open the frontend reset page.

Focused tests also cover category mapping and database constraints, optional and
incompatible organizations, nullable and unique serials with leading zeros,
model-form choices, legacy migration preservation and failure, and removed routes.

Migration `0003` assigns existing Django superusers application role `admin` and
other accounts role `client`. It aborts before changing data if a staff-only
account has no category, reporting its ID so its application role or client
category can be decided explicitly. It also reports existing organization fields
that conflict with the category. The migration preserves account IDs, passwords,
verification state, and Django privileges. After reviewing any reported IDs, apply
it locally with `uv run python manage.py migrate` from `backend/`.

## Reservations

The versioned client and admin reservation endpoints, booking payloads, availability responses, image upload rules, and integration dependencies are documented in [app/reservations/README.md](app/reservations/README.md).
