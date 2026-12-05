import type { NextRequest } from "next/server";
import { apiBaseUrl } from "@/lib/auth-service";
import { json } from "@/lib/auth-routes";
import { readSession, sessionAccess, sessionCookie } from "@/lib/session";

type Context = { params: Promise<{ path: string[] }> };
const filters = ["page", "search", "date_from", "date_until", "location", "meeting_point", "appointment_type", "status", "assignment", "booking_source"];

export async function GET(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const [id, action] = path;
  const collection = path.length === 1 && id === "list";
  const detail = path.length === 1 && /^\d+$/.test(id);
  const image = path.length === 2 && /^\d+$/.test(id) && action === "image";
  if (!collection && !detail && !image) return json({ detail: "Endpoint unavailable." }, 404);
  const cookie = request.cookies.get(sessionCookie)?.value;
  const access = await sessionAccess(cookie);
  if (!access) return json({ detail: "Session expired. Sign in again." }, 401);
  const user = await readSession(cookie);
  if (!user) return json({ detail: "Session expired. Sign in again." }, 401);
  if (user.role !== "admin") return json({ detail: "Admin access required." }, 403);
  const url = new URL(`admin/reservations/${collection ? "" : `${id}/${image ? "image/" : ""}`}`, apiBaseUrl);
  if (collection) for (const key of filters) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) url.searchParams.set(key, value);
  }
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${access}`, Accept: image ? "image/png,image/jpeg" : "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (image && response.ok) return new Response(response.body, { status: 200, headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return json({ detail: image && response.status === 404 ? "Image not found." : "Unexpected server response." }, response.status === 404 ? 404 : 502);
    }
    return json(await response.json(), response.status);
  } catch {
    return json({ detail: "Could not reach the reservations service." }, 503);
  }
}
