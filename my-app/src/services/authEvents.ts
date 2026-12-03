// Central auth event hooks for API modules (mobile app)
// Allows services to notify the auth layer about 401/unauthorized events

let unauthorizedHandler: (() => void) | null = null;

/**
 * Register a global handler that will be called whenever an API
 * detects an unauthorized (401) response.
 *
 * Typically set by the `AuthContext` to perform a forced logout
 * and clear all auth-related state.
 */
export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

/**
 * Clear the currently-registered unauthorized handler.
 * Useful when unmounting the auth provider.
 */
export function clearUnauthorizedHandler() {
  unauthorizedHandler = null;
}

/**
 * Notify the registered handler (if any) that an unauthorized
 * response was detected. Safe to call from anywhere in the app.
 */
export function notifyUnauthorized() {
  if (unauthorizedHandler) {
    unauthorizedHandler();
  }
}

