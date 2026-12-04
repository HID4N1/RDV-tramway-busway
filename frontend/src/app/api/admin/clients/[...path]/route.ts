import type { NextRequest } from "next/server";
import { apiBaseUrl } from "@/lib/auth-service";
import { json, sameOrigin } from "@/lib/auth-routes";
import { readSession, sessionAccess, sessionCookie } from "@/lib/session";

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const [resource, id, action] = path;
  const collection = path.length === 1 && resource === "clients";
  const detail = path.length === 2 && resource === "clients" && /^\d+$/.test(id);
  const operation = path.length === 3 && resource === "clients" && /^\d+$/.test(id) && ["activation", "password"].includes(action);
  if (!collection && !detail && !operation) return json({ detail: "Endpoint unavailable." }, 404);
  const method = request.method;
  if (!((method === "GET" && (collection || detail)) || (method === "POST" && (collection || action === "password" && operation)) || (method === "PATCH" && (detail || action === "activation" && operation)))) return json({ detail: "Method unavailable." }, 405);
  if (method !== "GET" && !sameOrigin(request)) return json({ detail: "Origin not allowed." }, 403);
  const cookie = request.cookies.get(sessionCookie)?.value;
  const user = await readSession(cookie);
  const access = await sessionAccess(cookie);
  if (!user || user.role !== "admin" || !access) return json({ detail: "Admin session required." }, 403);
  const url = new URL(`auth/${path.join("/")}/`, apiBaseUrl);
  if (method === "GET" && collection) for (const key of ["page", "search", "is_active", "category", "email_verified"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) url.searchParams.set(key, value);
  }
  try {
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json", ...(method === "GET" ? {} : { "Content-Type": "application/json" }) },
      body: method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    return json(await response.json(), response.status);
  } catch {
    return json({ detail: "Could not reach the clients service." }, 503);
  }
}

export async function GET(request: NextRequest, context: Context) { return forward(request, context); }
export async function POST(request: NextRequest, context: Context) { return forward(request, context); }
export async function PATCH(request: NextRequest, context: Context) { return forward(request, context); }
