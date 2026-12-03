import type { AuthError } from "./auth-service";

export type BrowserResult<T> = { ok: true; data: T } | { ok: false; error: AuthError };
export async function postAuth<T>(endpoint: string, body: object): Promise<BrowserResult<T>> {
  try {
    const response = await fetch(`/api/auth/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const data = await response.json();
    if (response.ok) return { ok: true, data };
    return { ok: false, error: { detail: data.detail ?? "La demande a échoué.", fields: data.fields ?? {} } };
  } catch { return { ok: false, error: { detail: "Connexion impossible. Réessayez plus tard.", fields: {} } }; }
}
export function errorText(error: AuthError) {
  return [error.detail, ...Object.entries(error.fields).map(([field, messages]) => `${field}: ${messages.join(" ")}`)].join(" ");
}
