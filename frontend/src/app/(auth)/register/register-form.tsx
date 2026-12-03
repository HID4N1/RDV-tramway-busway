"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { postAuth, errorText } from "@/lib/browser-auth";
import type { RegisterInput } from "@/lib/auth-service";
import styles from "../login/login.module.css";

export default function RegisterForm() {
  const [category, setCategory] = useState<RegisterInput["category"]>("student");
  const [email, setEmail] = useState("");
  const [stage, setStage] = useState<"register" | "verify" | "done">("register");
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const data = new FormData(event.currentTarget);
    if (stage === "register" && data.get("password") !== data.get("confirmPassword")) { setMessageIsError(true); setMessage("Les mots de passe ne correspondent pas."); return; }
    setBusy(true); setMessage("");
    const payload: object = stage === "register" ? {
      first_name: String(data.get("first_name")), last_name: String(data.get("last_name")),
      email: String(data.get("email")), phone: String(data.get("phone")), category,
      password: String(data.get("password")),
      ...(category === "student" ? { educational_establishment: String(data.get("educational_establishment") ?? "") } : { workplace: String(data.get("workplace") ?? "") }),
      ...(data.get("subscription_card_serial_number") ? { subscription_card_serial_number: String(data.get("subscription_card_serial_number")) } : {}),
    } satisfies RegisterInput : { email, verification_code: String(data.get("verification_code")) };
    const result = await postAuth<{ detail: string }>("register", payload);
    if (result.ok) {
      setMessageIsError(false);
      setMessage(result.data.detail);
      if (stage === "register") { setEmail(String(data.get("email"))); setStage("verify"); setCooldown(60); }
      else setStage("done");
    } else { setMessageIsError(true); setMessage(errorText(result.error)); }
    setBusy(false);
  }
  async function resend() {
    if (busy || cooldown) return;
    setBusy(true); setMessage("");
    const result = await postAuth<{ detail: string }>("register", { email, action: "resend" });
    setMessageIsError(!result.ok);
    setMessage(result.ok ? result.data.detail : errorText(result.error));
    if (result.ok) setCooldown(60);
    setBusy(false);
  }
  if (stage === "done") return <p className={`${styles.notice} ${styles.noticeSuccess}`} role="status">{message} <Link href="/login">Se connecter</Link></p>;
  if (stage === "verify") return <form className={styles.form} onSubmit={submit}>
    <p className={`${styles.notice} ${styles.noticeSuccess}`}>Un code a été envoyé à <strong>{email}</strong>.</p>
    <label htmlFor="verification_code">Code de vérification</label>
    <input id="verification_code" name="verification_code" inputMode="numeric" autoComplete="one-time-code" required />
    <button type="submit" disabled={busy}>{busy ? "Vérification…" : "Vérifier mon adresse"}</button>
    <button type="button" onClick={resend} disabled={busy || cooldown > 0}>Renvoyer le code {cooldown > 0 ? `(${cooldown} s)` : ""}</button>
    {message && <p className={`${styles.notice} ${messageIsError ? styles.noticeError : styles.noticeSuccess}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
  </form>;
  return <form className={styles.form} onSubmit={submit}>
    <label htmlFor="first_name">Prénom</label><input id="first_name" name="first_name" autoComplete="given-name" required />
    <label htmlFor="last_name">Nom</label><input id="last_name" name="last_name" autoComplete="family-name" required />
    <label htmlFor="email">Adresse e-mail</label><input id="email" name="email" type="email" autoComplete="email" required />
    <label htmlFor="phone">Téléphone</label><input id="phone" name="phone" type="tel" autoComplete="tel" required />
    <label htmlFor="category">Catégorie</label><select id="category" name="category" value={category} onChange={(event) => setCategory(event.target.value as RegisterInput["category"])}><option value="student">Étudiant</option><option value="employee">Employé</option></select>
    {category === "student" ? <><label htmlFor="educational_establishment">Établissement scolaire (facultatif)</label><input id="educational_establishment" name="educational_establishment" /></> : <><label htmlFor="workplace">Lieu de travail (facultatif)</label><input id="workplace" name="workplace" /></>}
    <label htmlFor="subscription_card_serial_number">Numéro de carte d’abonnement (facultatif)</label><input id="subscription_card_serial_number" name="subscription_card_serial_number" />
    <label htmlFor="password">Mot de passe</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
    <label htmlFor="confirmPassword">Confirmer le mot de passe</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
    <button type="submit" disabled={busy}>{busy ? "Création…" : "Créer mon compte"}</button>
    {message && <p className={`${styles.notice} ${messageIsError ? styles.noticeError : styles.noticeSuccess}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
  </form>;
}
