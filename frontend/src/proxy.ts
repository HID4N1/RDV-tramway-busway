import { NextResponse, type NextRequest } from "next/server";
import { readSession, sessionCookie } from "@/lib/session";
import { dashboardByRole } from "@/lib/roles";

export async function proxy(request: NextRequest) {
  const role = request.nextUrl.pathname.split("/")[1];
  const user = await readSession(request.cookies.get(sessionCookie)?.value);
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  if (user.role !== role) return NextResponse.redirect(new URL(dashboardByRole[user.role] ?? "/login", request.url));
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/client/:path*", "/admin/:path*", "/supervisor/:path*"] };
