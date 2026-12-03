import type { NextRequest } from "next/server";
import { forward } from "@/lib/auth-routes";
import { json } from "@/lib/auth-routes";
import { resetLinkUser } from "@/lib/auth-service";

export async function GET(request: NextRequest) {
  const uid = request.nextUrl.searchParams.get("uid");
  const token = request.nextUrl.searchParams.get("token");
  if (!uid || !token) return json({ detail: "Lien invalide ou expiré." }, 400);
  const result = await resetLinkUser(uid, token);
  return result.ok ? json(result.data, result.status) : json(result.error, result.status);
}

export function POST(request: NextRequest) { return forward(request, "resetPassword"); }
