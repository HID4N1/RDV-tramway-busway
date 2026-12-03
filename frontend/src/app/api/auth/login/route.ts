import type { NextRequest } from "next/server";
import { authRequest, type LoginData } from "@/lib/auth-service";
import { cookieOptions, createSession, safeUser, sessionCookie, tokenExpiry } from "@/lib/session";
import { json, sameOrigin } from "@/lib/auth-routes";
import { dashboardByRole } from "@/lib/roles";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return json({ detail: "Origine non autorisée.", fields: {} }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ detail: "Requête JSON invalide.", fields: {} }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ detail: "Requête invalide.", fields: {} }, 400);
  const result = await authRequest<LoginData>("login", body);
  if (!result.ok) return json(result.error, result.status);
  const user = safeUser(result.data.user);
  const exp = typeof result.data.access === "string" ? tokenExpiry(result.data.access) : null;
  if (!user || !exp) return json({ detail: "Réponse de connexion invalide.", fields: {} }, 502);
  if (!dashboardByRole[user.role]) return json({ detail: "Rôle de compte inconnu.", fields: {} }, 403);
  const response = json({ user });
  response.cookies.set(sessionCookie, await createSession(result.data.access, user, exp), { ...cookieOptions, expires: new Date(exp * 1000) });
  return response;
}
