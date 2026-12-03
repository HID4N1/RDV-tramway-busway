"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { postAuth, errorText } from "@/lib/browser-auth";
import styles from "../login/login.module.css";

function Form() {
  const params = useSearchParams();
  const uid = params.get("uid"); const token = params.get("token");
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const [messageIsError, setMessageIsError] = useState(false);
  const [linkState, setLinkState] = useState<{ first_name: string; last_name: string } | "checking" | "invalid">("checking");
  useEffect(() => {
    if (!uid || !token) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ uid, token });
    fetch(`/api/auth/reset-password?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((user) => { if (!controller.signal.aborted) setLinkState(user?.first_name && user?.last_name ? user : "invalid"); })
      .catch(() => { if (!controller.signal.aborted) setLinkState("invalid"); });
    return () => controller.abort();
  }, [uid, token]);
  if (!uid || !token || linkState === "invalid") return <p className={`${styles.notice} ${styles.noticeError}`} role="alert">Lien invalide ou expiré. <Link href="/forgot-password">Demander un nouveau lien</Link></p>;
  if (linkState === "checking") return <p className={styles.notice} role="status">Vérification du lien…</p>;
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const data = new FormData(event.currentTarget);
    if (data.get("password") !== data.get("confirmPassword")) { setMessageIsError(true); setMessage("Les mots de passe ne correspondent pas."); return; }
    setBusy(true); setMessage("");
    const result = await postAuth<{ detail: string }>("reset-password", { uid, token, new_password: String(data.get("password")) });
    setMessageIsError(!result.ok);
    setMessage(result.ok ? "Mot de passe modifié avec succès." : errorText(result.error)); setDone(result.ok); setBusy(false);
  }
  return <form className={styles.form} onSubmit={handleSubmit}>
    <p className={`${styles.notice} ${styles.noticeSuccess}`}>Bon retour, <strong>{linkState.first_name} {linkState.last_name}</strong>.</p>
    {!done && <><label htmlFor="password">Nouveau mot de passe</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
    <label htmlFor="confirmPassword">Confirmer le nouveau mot de passe</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
    <button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer le nouveau mot de passe"}</button></>}
    {message && <p className={`${styles.notice} ${messageIsError ? styles.noticeError : styles.noticeSuccess}`} role={messageIsError ? "alert" : "status"}>{message} {done && <Link href="/login">Se connecter</Link>}</p>}
  </form>;
}
export default function ResetPasswordForm() { return <Suspense><Form /></Suspense>; }
