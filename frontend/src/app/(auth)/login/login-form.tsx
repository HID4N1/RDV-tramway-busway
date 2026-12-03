"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/auth-context";
import { dashboardByRole } from "@/lib/roles";
import { errorText } from "@/lib/browser-auth";
import styles from "./login.module.css";

export default function LoginForm() {
  const { status } = useAuth();
  return <LoginFields key={status} />;
}

function LoginFields() {
  const router = useRouter();
  const { login } = useAuth();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const result = await login(String(data.get("identifier")), String(data.get("password")));
    if (result.ok) {
      const destination = dashboardByRole[result.data.user.role];
      if (destination) { router.push(destination); router.refresh(); }
      else { setMessage("Rôle de compte inconnu."); setBusy(false); }
    } else { setMessage(errorText(result.error)); setBusy(false); }
  }
  return <form className={styles.form} onSubmit={handleSubmit}>
    <label htmlFor="identifier">Adresse e-mail ou téléphone</label>
    <input id="identifier" name="identifier" type="text" autoComplete="username" required />
    <label htmlFor="password">Mot de passe</label>
    <input id="password" name="password" type="password" autoComplete="current-password" required />
    <button type="submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
    {message && <p className={`${styles.notice} ${styles.noticeError}`} role="alert">{message}</p>}
  </form>;
}
