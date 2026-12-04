import "server-only";

const baseUrl = process.env.NEXT_PUBLIC_API_URL;
if (!baseUrl) throw new Error("NEXT_PUBLIC_API_URL is required");
const parsedBaseUrl = new URL(baseUrl);
if (!(["http:", "https:"].includes(parsedBaseUrl.protocol)) || parsedBaseUrl.username || parsedBaseUrl.password || !parsedBaseUrl.pathname.endsWith("/api/v1/")) {
  throw new Error("NEXT_PUBLIC_API_URL must be a credential-free /api/v1/ URL");
}
export const apiBaseUrl = parsedBaseUrl;

const endpoints = {
  register: "auth/register/",
  login: "auth/login/",
  forgotPassword: "auth/forgot-password/",
  resetPassword: "auth/reset-password/",
} as const;

export type AuthError = { detail: string; fields: Record<string, string[]> };
export type AuthResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: AuthError };
export type User = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  phone?: string;
  category?: "student" | "employee" | null;
  educational_establishment?: string;
  workplace?: string;
  subscription_card_serial_number?: string | null;
};
export type RegisterInput = { first_name: string; last_name: string; email: string; phone: string; category: "student" | "employee"; password: string; educational_establishment?: string; workplace?: string; subscription_card_serial_number?: string };
export type LoginInput = { identifier: string; password: string };
export type LoginData = { access: string; user: User };

type Endpoint = keyof typeof endpoints;

export async function authRequest<T>(endpoint: Endpoint, payload: object): Promise<AuthResult<T>> {
  try {
    const response = await fetch(new URL(endpoints[endpoint], apiBaseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return { ok: false, status: 502, error: { detail: "Réponse inattendue du serveur. Réessayez plus tard.", fields: {} } };
    }
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, status: 502, error: { detail: "Réponse inattendue du serveur.", fields: {} } };
    }
    if (response.ok) return { ok: true, status: response.status, data: data as T };
    const body = data as Record<string, unknown>;
    const fields: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key !== "detail") fields[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    }
    return { ok: false, status: response.status, error: { detail: typeof body.detail === "string" ? body.detail : "Veuillez corriger les champs indiqués.", fields } };
  } catch {
    return { ok: false, status: 503, error: { detail: "Connexion au serveur impossible. Réessayez plus tard.", fields: {} } };
  }
}

export async function resetLinkUser(uid: string, token: string): Promise<AuthResult<{ first_name: string; last_name: string }>> {
  try {
    const url = new URL(endpoints.resetPassword, apiBaseUrl);
    url.searchParams.set("uid", uid);
    url.searchParams.set("token", token);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const data = await response.json();
    return response.ok
      ? { ok: true, status: response.status, data }
      : { ok: false, status: response.status, error: { detail: data.detail ?? "Lien invalide ou expiré.", fields: {} } };
  } catch {
    return { ok: false, status: 503, error: { detail: "Connexion au serveur impossible. Réessayez plus tard.", fields: {} } };
  }
}
