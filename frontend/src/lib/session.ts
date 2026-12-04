import "server-only";
import { EncryptJWT, jwtDecrypt } from "jose";
import { createHash } from "node:crypto";
import { apiBaseUrl } from "./auth-service";
import type { User } from "./auth-service";

export const sessionCookie = "rdv_session";
const secret = process.env.AUTH_SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error("AUTH_SESSION_SECRET must contain at least 32 characters");
const key = createHash("sha256").update(secret).digest();

export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export function safeUser(value: unknown): User | null {
  if (!value || typeof value !== "object") return null;
  const user = value as Record<string, unknown>;
  if (!["id", "first_name", "last_name", "email", "role"].every((field) => typeof user[field] === "string" || (field === "id" && typeof user[field] === "number"))) return null;
  const profile: Pick<User, "phone" | "category" | "educational_establishment" | "workplace" | "subscription_card_serial_number"> = {};
  if (typeof user.phone === "string") profile.phone = user.phone;
  if (user.category === "student" || user.category === "employee" || user.category === null) profile.category = user.category;
  if (typeof user.educational_establishment === "string") profile.educational_establishment = user.educational_establishment;
  if (typeof user.workplace === "string") profile.workplace = user.workplace;
  if (typeof user.subscription_card_serial_number === "string" || user.subscription_card_serial_number === null) {
    profile.subscription_card_serial_number = user.subscription_card_serial_number;
  }
  return {
    id: String(user.id),
    first_name: String(user.first_name),
    last_name: String(user.last_name),
    email: String(user.email),
    role: String(user.role),
    ...profile,
  };
}

export function tokenExpiry(access: string): number | null {
  const parts = access.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" && Number.isSafeInteger(payload.exp) && payload.exp > Date.now() / 1000 ? payload.exp : null;
  } catch { return null; }
}

export async function createSession(access: string, user: User, exp: number) {
  return new EncryptJWT({ access, user }).setProtectedHeader({ alg: "dir", enc: "A256GCM" }).setIssuedAt().setExpirationTime(exp).encrypt(key);
}

export async function readSession(value?: string): Promise<User | null> {
  const access = await sessionAccess(value);
  if (!access) return null;
  try {
    const response = await fetch(new URL("auth/session/", apiBaseUrl), {
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return null;
    const user = safeUser((data as { user?: unknown }).user);
    return user && ["client", "admin", "supervisor"].includes(user.role) ? user : null;
  } catch { return null; }
}

export async function sessionAccess(value?: string): Promise<string | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key, { clockTolerance: 0 });
    if (typeof payload.access !== "string" || !tokenExpiry(payload.access)) return null;
    return safeUser(payload.user) ? payload.access : null;
  } catch { return null; }
}
