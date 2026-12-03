"use client";

import { useState } from "react";
import { useAuth } from "@/context/auth-context";

export function LogoutButton() {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} onClick={async () => { setBusy(true); await logout(); setBusy(false); }}>Se déconnecter</button>;
}
