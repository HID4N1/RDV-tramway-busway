import type { NextRequest } from "next/server";
import { cookieOptions, readSession, sessionCookie } from "@/lib/session";
import { json } from "@/lib/auth-routes";

export async function GET(request: NextRequest) {
  const value = request.cookies.get(sessionCookie)?.value;
  const user = await readSession(value);
  const response = json({ user });
  if (value && !user) response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
