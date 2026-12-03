import "server-only";
import { EncryptJWT, jwtDecrypt } from "jose";
import type { User } from "./auth-service";

export const sessionCookie = "rdv_session";
const secret = process.env.AUTH_SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error("AUTH_SESSION_SECRET must contain at least 32 characters");
const key = new TextEncoder().encode(secret.slice(0, 32));

export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export function safeUser(value: unknown): User | null {
  if (!value || typeof value !== "object") return null;
  const user = value as Record<string, unknown>;
  if (!["id", "first_name", "last_name", "email", "role"].every((field) => typeof user[field] === "string" || (field === "id" && typeof user[field] === "number"))) return null;
  return { id: String(user.id), first_name: String(user.first_name), last_name: String(user.last_name), email: String(user.email), role: String(user.role) };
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
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key, { clockTolerance: 0 });
    if (typeof payload.access !== "string" || !tokenExpiry(payload.access)) return null;
    return safeUser(payload.user);
  } catch { return null; }
}
