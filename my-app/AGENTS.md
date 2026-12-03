# Mobile Agent Guide

Applies to `my-app/`. Inherit the root `AGENTS.md`.

## Shape of the mobile app

- `App.tsx`: authentication and navigation composition.
- `src/navigation/`: stack and tab route definitions.
- `src/screens/`: login, mission, notification, feedback, and profile flows.
- `src/services/`: typed backend clients and shared HTTP/auth behavior.
- `src/context/AuthContext.tsx`: authentication state.
- `src/components/`, `src/styles/`, `src/types/`: reusable UI and contracts.

## Implementation rules

- Keep strict TypeScript clean; do not use `any` to bypass API contract errors.
- Keep requests in `src/services/`; screens should coordinate UI state.
- Use navigation parameter types when adding or changing routes.
- Treat `EXPO_PUBLIC_*` values as public application data; never store secrets.
- Preserve centralized token expiration/logout behavior in the shared HTTP and
  auth modules.
- Design field workflows for slow/unreliable networks: visible progress,
  retryable errors, duplicate-submit prevention, and clear final state.
- Receipt images and location data are sensitive. Request only necessary device
  permissions and do not log payloads or persist them casually.
- Backend role/object authorization remains authoritative.

## Commands

Run from `my-app/`:

```bash
npm ci
npx tsc --noEmit
npm start
```

There is currently no automated mobile test script. For logic changes, add an
appropriate test setup only as part of an explicitly scoped change; always run
the type check. Update `my-app/.env.example` when public configuration changes.
