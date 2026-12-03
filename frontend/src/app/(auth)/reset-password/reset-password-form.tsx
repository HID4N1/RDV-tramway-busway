"use client";

import { useState, type FormEvent } from "react";

import styles from "../login/login.module.css";

export default function ResetPasswordForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    if (formData.get("password") !== formData.get("confirmPassword")) {
      setMessage("Les mots de passe ne correspondent pas.");
      return;
    }

    setMessage(
      "La réinitialisation n’est pas encore reliée au serveur. Votre mot de passe n’a pas été modifié.",
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor="password">Nouveau mot de passe</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        placeholder="8 caractères minimum"
        required
      />

      <label htmlFor="confirmPassword">Confirmer le nouveau mot de passe</label>
      <input
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        minLength={8}
        placeholder="Répétez votre mot de passe"
        required
      />

      <button type="submit">Enregistrer le nouveau mot de passe</button>
      <p className={styles.notice} role="status" aria-live="polite">
        {message ||
          "La réinitialisation nécessite le lien reçu par e-mail et un service serveur configuré."}
      </p>
    </form>
  );
}
