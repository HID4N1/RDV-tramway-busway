"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/lib/auth-service";
import { postAuth, type BrowserResult } from "@/lib/browser-auth";

type AuthContextValue = {
  user: User | null;
  status: "loading" | "authenticated" | "anonymous";
  login: (identifier: string, password: string) => Promise<BrowserResult<{ user: User }>>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" }).then((response) => response.json()).then((data) => {
      setUser(data.user ?? null);
      setStatus(data.user ? "authenticated" : "anonymous");
    }).catch(() => setStatus("anonymous"));
  }, []);
  const login = useCallback(async (identifier: string, password: string) => {
    const result = await postAuth<{ user: User }>("login", { identifier, password });
    if (result.ok) { setUser(result.data.user); setStatus("authenticated"); }
    return result;
  }, []);
  const logout = useCallback(async () => {
    const result = await postAuth("logout", {});
    if (result.ok) { setUser(null); setStatus("anonymous"); router.push("/login"); router.refresh(); }
  }, [router]);
  return <AuthContext.Provider value={{ user, status, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth requires AuthProvider");
  return value;
}
