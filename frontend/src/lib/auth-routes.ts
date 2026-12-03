import { NextResponse, type NextRequest } from "next/server";
import { authRequest, type AuthResult } from "./auth-service";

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
