"use client";

import { useState, type FormEvent } from "react";

import styles from "../login/login.module.css";

export default function RegisterForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    if (formData.get("password") !== formData.get("confirmPassword")) {
      setMessage("Les mots de passe ne correspondent pas.");
      return;
    }

    setMessage(
      "Le service de création de compte n’est pas encore relié au serveur. Vos informations n’ont pas été enregistrées.",
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor="fullName">Nom complet</label>
      <input
        id="fullName"
        name="fullName"
        type="text"
        autoComplete="name"
        placeholder="Votre nom complet"
        required
      />

      <label htmlFor="email">Adresse e-mail</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="nom@exemple.com"
        required
      />

      <label htmlFor="phone">Téléphone</label>
      <input
        id="phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+212 6 00 00 00 00"
        required
      />

      <label htmlFor="password">Mot de passe</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        placeholder="8 caractères minimum"
        required
      />

      <label htmlFor="confirmPassword">Confirmer le mot de passe</label>
      <input
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        minLength={8}
        placeholder="Répétez votre mot de passe"
        required
      />

      <button type="submit">Créer mon compte</button>
      <p className={styles.notice} role="status" aria-live="polite">
        {message ||
          "La création de compte nécessite la connexion au service serveur."}
      </p>
    </form>
  );
}
