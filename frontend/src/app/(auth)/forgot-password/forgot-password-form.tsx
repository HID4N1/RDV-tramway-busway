"use client";

import { useState, type FormEvent } from "react";

import styles from "../login/login.module.css";

export default function ForgotPasswordForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(
      "La récupération de mot de passe n’est pas encore reliée au serveur. Aucun e-mail n’a été envoyé.",
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor="email">Adresse e-mail</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="nom@exemple.com"
        required
      />

      <button type="submit">Demander un lien de réinitialisation</button>
      <p className={styles.notice} role="status" aria-live="polite">
        {message ||
          "La demande sera envoyée lorsque le service de récupération sera configuré."}
      </p>
    </form>
  );
}
