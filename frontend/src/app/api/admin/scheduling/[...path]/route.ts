import type { NextRequest } from "next/server";
import { apiBaseUrl } from "@/lib/auth-service";
import { json, sameOrigin } from "@/lib/auth-routes";
import { readSession, sessionAccess, sessionCookie } from "@/lib/session";

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const [resource, id, action] = path;
  const single = ["booking-settings", "availability"].includes(resource) && path.length === 1;
  const collection = ["schedules", "schedule-exceptions"].includes(resource) && path.length === 1;
  const detail = ["schedules", "schedule-exceptions"].includes(resource) && path.length === 2 && /^\d+$/.test(id);
  const activation = resource === "schedules" && path.length === 3 && /^\d+$/.test(id) && action === "activation";
  if (!single && !collection && !detail && !activation) return json({ detail: "Endpoint unavailable." }, 404);
  const method = request.method;
  if (!((method === "GET" && (single || collection || detail)) ||
    (method === "POST" && collection) ||
    (method === "PATCH" && (detail || activation || resource === "booking-settings" && single)) ||
    (method === "DELETE" && resource === "schedule-exceptions" && detail))) return json({ detail: "Method unavailable." }, 405);
  if (method !== "GET" && !sameOrigin(request)) return json({ detail: "Origin not allowed." }, 403);
  const cookie = request.cookies.get(sessionCookie)?.value;
  const user = await readSession(cookie);
  const access = await sessionAccess(cookie);
  if (!user || user.role !== "admin" || !access) return json({ detail: "Admin session required." }, 403);
  const url = new URL(`${path.join("/")}/`, apiBaseUrl);
  if (method === "GET") {
    for (const key of ["page", "location", "meeting_point", "is_active", "schedule", "date", "date_from", "date_until"]) {
      const value = request.nextUrl.searchParams.get(key);
      if (value !== null) url.searchParams.set(key, value);
    }
  }
  try {
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json", ...(method === "GET" || method === "DELETE" ? {} : { "Content-Type": "application/json" }) },
      body: method === "POST" || method === "PATCH" ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 204) return new Response(null, { status: 204 });
    const data: unknown = await response.json();
    return json(data, response.status);
  } catch {
    return json({ detail: "Could not reach the scheduling service." }, 503);
  }
}

export async function GET(request: NextRequest, context: Context) { return forward(request, context); }
export async function POST(request: NextRequest, context: Context) { return forward(request, context); }
export async function PATCH(request: NextRequest, context: Context) { return forward(request, context); }
export async function DELETE(request: NextRequest, context: Context) { return forward(request, context); }
