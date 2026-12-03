import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, sessionCookie } from "./session";
import { dashboardByRole } from "./roles";

export async function requireRole(role: string) {
  const user = await readSession((await cookies()).get(sessionCookie)?.value);
  if (!user) redirect("/login");
  if (user.role !== role) redirect(dashboardByRole[user.role] ?? "/login");
}
