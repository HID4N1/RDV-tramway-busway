import type { NextRequest } from "next/server";
import { apiBaseUrl } from "@/lib/auth-service";
import { json, sameOrigin } from "@/lib/auth-routes";
import { readSession, sessionAccess, sessionCookie } from "@/lib/session";

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const [resource, id, action] = path;
  if (!["locations", "meeting-points"].includes(resource) ||
    !(path.length === 1 || (path.length === 2 && /^\d+$/.test(id)) ||
      (path.length === 3 && /^\d+$/.test(id) && action === "activation"))) {
    return json({ detail: "Endpoint unavailable." }, 404);
  }
  const method = request.method;
  if (!((method === "GET" && path.length <= 2) ||
    (method === "POST" && path.length === 1) ||
    (method === "PATCH" && path.length >= 2))) return json({ detail: "Method unavailable." }, 405);
  if (method !== "GET" && !sameOrigin(request)) return json({ detail: "Origin not allowed." }, 403);
  const cookie = request.cookies.get(sessionCookie)?.value;
  const user = await readSession(cookie);
  const access = await sessionAccess(cookie);
  if (!user || user.role !== "admin" || !access) return json({ detail: "Admin session required." }, 403);
  const url = new URL(`${path.join("/")}/`, apiBaseUrl);
  if (method === "GET" && path.length === 1) {
    for (const key of ["page", "search", "is_active", "location"]) {
      const value = request.nextUrl.searchParams.get(key);
      if (value !== null) url.searchParams.set(key, value);
    }
  }
  try {
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json", ...(method === "GET" ? {} : { "Content-Type": "application/json" }) },
      body: method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data: unknown = await response.json();
    return json(data, response.status);
  } catch {
    return json({ detail: "Could not reach the places service." }, 503);
  }
}

export async function GET(request: NextRequest, context: Context) { return forward(request, context); }
export async function POST(request: NextRequest, context: Context) { return forward(request, context); }
export async function PATCH(request: NextRequest, context: Context) { return forward(request, context); }
