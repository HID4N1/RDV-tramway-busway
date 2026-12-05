"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/lib/auth-service";
import { postAuth, type BrowserResult } from "@/lib/browser-auth";

type AuthContextValue = {
  user: User | null;
  status: "loading" | "authenticated" | "anonymous";
  refreshUser: () => Promise<User | null>;
  login: (identifier: string, password: string) => Promise<BrowserResult<{ user: User }>>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const refreshUser = useCallback(async () => {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    if (!response.ok) throw new Error("Session refresh failed.");
    const data = await response.json() as { user?: User | null };
    const currentUser = data.user ?? null;
    setUser(currentUser);
    setStatus(currentUser ? "authenticated" : "anonymous");
    return currentUser;
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try { await refreshUser(); }
      catch { if (active) setStatus("anonymous"); }
    })();
    return () => { active = false; };
  }, [refreshUser]);
  const login = useCallback(async (identifier: string, password: string) => {
    const result = await postAuth<{ user: User }>("login", { identifier, password });
    if (result.ok) { setUser(result.data.user); setStatus("authenticated"); }
    return result;
  }, []);
  const logout = useCallback(async () => {
    const result = await postAuth("logout", {});
    if (result.ok) { setUser(null); setStatus("anonymous"); router.push("/login"); router.refresh(); }
  }, [router]);
  return <AuthContext.Provider value={{ user, status, refreshUser, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth requires AuthProvider");
  return value;
}
