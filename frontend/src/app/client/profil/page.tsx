"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/auth-context";
import type { User } from "@/lib/auth-service";
import styles from "./page.module.css";

function displayName(user: User | null) {
  if (!user) return "Chargement du profil…";
  return `${user.first_name} ${user.last_name}`.trim() || user.email;
}

function initials(user: User | null) {
  if (!user) return "?";
  return `${user.first_name[0] ?? ""}${user.last_name[0] ?? ""}`.toUpperCase() || "?";
}

function categoryLabel(category: User["category"]) {
  if (category === "student") return "Étudiant";
  if (category === "employee") return "Salarié";
  return "Non renseigné";
}

export default function ClientProfilePage() {
  const { user, status } = useAuth();
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage("Les modifications ne sont pas enregistrées : l’API de profil n’est pas disponible.");
  }

  function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.currentTarget.reset();
    setPasswordMessage("Le mot de passe n’a pas été modifié et aucun e-mail n’a été envoyé : cette action nécessite une API serveur.");
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>ESPACE CLIENT</p>
        <h1>Mon profil</h1>
        <p className={styles.intro}>
          Consultez vos informations personnelles et gérez les paramètres de votre compte.
        </p>
      </header>

      <aside className={styles.notice} role="status">
        <span className={styles.noticeIcon} aria-hidden="true">i</span>
        <p>
          <strong>Interface uniquement.</strong> Le backend n’a pas été modifié : les formulaires ci-dessous ne
          sauvegardent pas de changements et n’envoient aucun e-mail.
        </p>
      </aside>

      <section className={styles.identity} aria-label="Résumé du compte">
        <div className={styles.avatar} aria-hidden="true">{initials(user)}</div>
        <div className={styles.identityText}>
          <h2>{displayName(user)}</h2>
          <p>{user?.email ?? (status === "loading" ? " " : "Compte indisponible")}</p>
        </div>
        <span className={styles.role}>Client</span>
      </section>

      <div className={styles.sections}>
        <section className={styles.infoCard} aria-labelledby="personal-info-heading">
          <div className={styles.sectionHeading}>
            <span className={styles.sectionIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M5 21a7 7 0 0 1 14 0" />
              </svg>
            </span>
            <div>
              <h2 id="personal-info-heading">Informations personnelles</h2>
              <p>Modifiez les informations associées à votre compte.</p>
            </div>
          </div>

          <form className={styles.formFields} onSubmit={handleProfileSubmit}>
            <div className={styles.fieldRow}>
              <label className={styles.field}>
                Prénom
                <input name="first_name" type="text" defaultValue={user?.first_name ?? ""} autoComplete="given-name" required />
              </label>
              <label className={styles.field}>
                Nom
                <input name="last_name" type="text" defaultValue={user?.last_name ?? ""} autoComplete="family-name" required />
              </label>
            </div>
            <label className={styles.field}>
              Adresse e-mail
              <input name="email" type="email" value={user?.email ?? ""} autoComplete="email" disabled />
              <span className={styles.optional}>L’adresse e-mail ne peut pas être modifiée ici.</span>
            </label>
            <label className={styles.field}>
              Téléphone
              <input name="phone" type="tel" defaultValue={user?.phone ?? ""} autoComplete="tel" />
            </label>
            <label className={styles.field}>
              Catégorie
              <select name="category" defaultValue={user?.category ?? ""}>
                <option value="">Non renseignée</option>
                <option value="student">Étudiant</option>
                <option value="employee">Salarié</option>
              </select>
            </label>
            {user?.category === "student" && (
              <label className={styles.field}>
                Établissement
                <input name="educational_establishment" type="text" defaultValue={user.educational_establishment ?? ""} />
              </label>
            )}
            {user?.category === "employee" && (
              <label className={styles.field}>
                Lieu de travail
                <input name="workplace" type="text" defaultValue={user.workplace ?? ""} />
              </label>
            )}
            <label className={styles.field}>
              Numéro de carte d’abonnement
              <input name="subscription_card_serial_number" type="text" defaultValue={user?.subscription_card_serial_number ?? ""} />
            </label>
            <div className={styles.formActions}>
              <span className={styles.optional}>Les changements restent temporaires sur cette page.</span>
              <button className={styles.submitButton} type="submit">Enregistrer les modifications</button>
            </div>
            {profileMessage && <p className={styles.formError} role="status">{profileMessage}</p>}
          </form>
        </section>

        <section className={styles.infoCard} aria-labelledby="account-info-heading">
          <div className={styles.sectionHeading}>
            <span className={styles.sectionIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="5" width="16" height="14" rx="2" />
                <path d="M8 9h8M8 13h5" />
              </svg>
            </span>
            <div>
              <h2 id="account-info-heading">Mon compte</h2>
              <p>Résumé des informations enregistrées.</p>
            </div>
          </div>
          <dl className={styles.details}>
            <div className={styles.detail}><dt>Nom complet</dt><dd>{displayName(user)}</dd></div>
            <div className={styles.detail}><dt>E-mail</dt><dd>{user?.email ?? "—"}</dd></div>
            <div className={styles.detail}><dt>Téléphone</dt><dd>{user?.phone || "Non renseigné"}</dd></div>
            <div className={styles.detail}><dt>Catégorie</dt><dd>{categoryLabel(user?.category)}</dd></div>
            <div className={styles.detail}><dt>Abonnement</dt><dd>{user?.subscription_card_serial_number || "Aucune carte renseignée"}</dd></div>
          </dl>
        </section>
      </div>

      <section className={styles.passwordCard} aria-labelledby="password-heading">
        <div className={styles.sectionHeading}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
            </svg>
          </span>
          <div>
            <h2 id="password-heading">Mot de passe</h2>
            <p>Choisissez un nouveau mot de passe pour votre compte.</p>
          </div>
        </div>
        <form onSubmit={handlePasswordSubmit}>
          <div className={styles.passwordFields}>
            <label className={styles.field}>
              Mot de passe actuel
              <input name="current_password" type="password" autoComplete="current-password" required />
            </label>
            <label className={styles.field}>
              Nouveau mot de passe
              <input name="new_password" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <label className={styles.field}>
              Confirmer le nouveau mot de passe
              <input name="confirm_password" type="password" autoComplete="new-password" minLength={8} required />
            </label>
          </div>
          <div className={styles.formActions}>
            <p className={styles.passwordHint}>Aucun e-mail de notification ne peut être envoyé sans prise en charge côté serveur.</p>
            <button className={styles.submitButton} type="submit">Modifier le mot de passe</button>
          </div>
          {passwordMessage && <p className={styles.formError} role="status">{passwordMessage}</p>}
        </form>
      </section>
    </main>
  );
}
