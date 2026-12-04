import { NextResponse, type NextRequest } from "next/server";
import { apiBaseUrl, authRequest, type AuthResult } from "./auth-service";
import { cookieOptions, sessionAccess, sessionCookie } from "./session";

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !request.headers.get("host")) return false;
  try {
    const url = new URL(origin);
    return url.host === request.headers.get("host") && url.protocol === request.nextUrl.protocol && (!site || site === "same-origin");
  } catch { return false; }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function forward<T>(request: NextRequest, endpoint: "register" | "forgotPassword" | "resetPassword") {
  if (!sameOrigin(request)) return json({ detail: "Origine non autorisée.", fields: {} }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ detail: "Requête JSON invalide.", fields: {} }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ detail: "Requête invalide.", fields: {} }, 400);
  const result: AuthResult<T> = await authRequest<T>(endpoint, body);
  return result.ok ? json(result.data, result.status) : json(result.error, result.status);
}

export async function forwardAuthenticated(
  request: NextRequest,
  endpoint: "profile" | "change-password",
  method: "PATCH" | "POST",
) {
  if (!sameOrigin(request)) return json({ detail: "Origine non autorisée.", fields: {} }, 403);
  const access = await sessionAccess(request.cookies.get(sessionCookie)?.value);
  if (!access) return json({ detail: "Session expirée. Reconnectez-vous.", fields: {} }, 401);

  let body: unknown;
  try { body = await request.json(); } catch { return json({ detail: "Requête JSON invalide.", fields: {} }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ detail: "Requête invalide.", fields: {} }, 400);
  }

  try {
    const upstream = await fetch(new URL(`auth/${endpoint}/`, apiBaseUrl), {
      method,
      headers: {
        Authorization: `Bearer ${access}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return json({ detail: "Réponse inattendue du serveur.", fields: {} }, 502);
    }
    const data: unknown = await upstream.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return json({ detail: "Réponse inattendue du serveur.", fields: {} }, 502);
    }

    const response = json(data, upstream.status);
    if (upstream.status === 401 || (endpoint === "change-password" && upstream.ok)) {
      response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
    }
    return response;
  } catch {
    return json({ detail: "Connexion au serveur impossible. Réessayez plus tard.", fields: {} }, 503);
  }
}
