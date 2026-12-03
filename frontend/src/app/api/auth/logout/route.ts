import type { NextRequest } from "next/server";
import { cookieOptions, sessionCookie } from "@/lib/session";
import { json, sameOrigin } from "@/lib/auth-routes";

export function POST(request: NextRequest) {
  if (!sameOrigin(request)) return json({ detail: "Origine non autorisée.", fields: {} }, 403);
  const response = json({ detail: "Déconnexion réussie." });
  response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
