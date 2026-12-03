"use client";

import { useState, type FormEvent } from "react";
import { postAuth, errorText } from "@/lib/browser-auth";
import styles from "../login/login.module.css";

export default function ForgotPasswordForm() {
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const result = await postAuth<{ detail: string }>("forgot-password", { email: String(data.get("email")) });
    setMessageIsError(!result.ok);
    setMessage(result.ok ? result.data.detail : errorText(result.error)); setBusy(false);
  }
  return <form className={styles.form} onSubmit={handleSubmit}>
    <label htmlFor="email">Adresse e-mail</label>
    <input id="email" name="email" type="email" autoComplete="email" required />
    <button type="submit" disabled={busy}>{busy ? "Envoi…" : "Demander un lien de réinitialisation"}</button>
    {message && <p className={`${styles.notice} ${messageIsError ? styles.noticeError : styles.noticeSuccess}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
  </form>;
}
