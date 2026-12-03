import type { NextRequest } from "next/server";
import { cookieOptions, sessionAccess, sessionCookie } from "@/lib/session";
import { json, sameOrigin } from "@/lib/auth-routes";
import { apiBaseUrl } from "@/lib/auth-service";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return json({ detail: "Origine non autorisée.", fields: {} }, 403);
  const access = await sessionAccess(request.cookies.get(sessionCookie)?.value);
  if (access) {
    try {
      const upstream = await fetch(new URL("auth/session/", apiBaseUrl), {
        method: "POST", headers: { Authorization: `Bearer ${access}` }, cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (upstream.status >= 500) return json({ detail: "Déconnexion impossible. Réessayez." }, 503);
    } catch { return json({ detail: "Déconnexion impossible. Réessayez." }, 503); }
  }
  const response = json({ detail: "Déconnexion réussie." });
  response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
