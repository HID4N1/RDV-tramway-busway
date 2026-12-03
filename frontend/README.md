# RDVTRAMWAYBUSWAY frontend

Next.js 16 frontend for the Django accounts API. The login page serves clients,
admins, and supervisors; registration creates client accounts.

## Local setup

```sh
npm ci
cp .env.example .env
# Set AUTH_SESSION_SECRET to a unique random value of at least 32 characters.
# Set NEXT_PUBLIC_API_URL to the local Django /api/v1/ base URL.
npm run dev
```

The backend needs `DJANGO_DEBUG=true` for local development. Run `npm run lint`,
`npx tsc --noEmit`, and `npm run build` before deployment.

`NEXT_PUBLIC_API_URL` is public and must be a credential-free HTTP(S) URL ending
in `/api/v1/`. `AUTH_SESSION_SECRET` is server-only; set a unique value in each
deployment. Keep `.env` outside version control. The encrypted `rdv_session`
cookie is HttpOnly, SameSite=Lax, and Secure in production. Production therefore
requires HTTPS. No token is stored in browser storage or returned by Next.js
session responses.

Protected dashboards validate the current session with Django on each request.
Logout revokes its server-side session record, while password reset revokes all
records for that account. The access token has a 15-minute lifetime and there
is no refresh token; users must sign in again after expiry.
