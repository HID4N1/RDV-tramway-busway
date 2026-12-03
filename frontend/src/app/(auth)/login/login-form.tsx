"use client";

import { useState, type FormEvent } from "react";

import styles from "./login.module.css";

export default function LoginForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(
      "La connexion n’est pas encore reliée au serveur. Veuillez réessayer plus tard.",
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

      <label htmlFor="password">Mot de passe</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Votre mot de passe"
        required
      />

      <button type="submit">Se connecter</button>
      <p className={styles.notice} role="status" aria-live="polite">
        {message ||
          "Le service de connexion doit être configuré pour accéder à votre compte."}
      </p>
    </form>
  );
}
