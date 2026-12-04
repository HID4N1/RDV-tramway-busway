"use client";

import { useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";

export function LogoutButton({ label = "Se déconnecter", className, showIcon = false }: { label?: string; className?: string; showIcon?: boolean }) {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  async function handleLogout() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try { await logout(); }
    finally { pending.current = false; setBusy(false); }
  }

  return <button type="button" className={className} disabled={busy} aria-busy={busy} onClick={handleLogout}>
    {showIcon && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></svg>}
    <span>{busy ? "Logging out…" : label}</span>
  </button>;
}
