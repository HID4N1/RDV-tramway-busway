"use client";

import { useAuth } from "@/context/auth-context";
import styles from "./page.module.css";

export default function ClientSubscriptionPage() {
  const { user, status } = useAuth();
  const category = user?.category === "student"
    ? "Étudiant"
    : user?.category === "employee"
      ? "Salarié"
      : "Non renseignée";
  const organization = user?.category === "student"
    ? user.educational_establishment
    : user?.category === "employee"
      ? user.workplace
      : undefined;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>ESPACE CLIENT</p>
        <h1>Mon abonnement</h1>
        <p className={styles.intro}>
          Retrouvez les informations d’abonnement enregistrées dans votre profil.
        </p>
      </header>

      {status === "loading" ? (
        <p className={styles.message} aria-live="polite">Chargement de vos informations…</p>
      ) : !user ? (
        <p className={styles.message} role="alert">
          Impossible de charger les informations de votre compte. Actualisez la page pour réessayer.
        </p>
      ) : (
        <>
          <section className={styles.card} aria-labelledby="card-title">
            <div className={styles.cardHeader}>
              <div>
                <p className={styles.cardEyebrow}>CARTE D’ABONNEMENT</p>
                <h2 id="card-title">Votre numéro de carte</h2>
              </div>
              <div className={styles.cardMark} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M3 10h18M7 15h4" />
                </svg>
              </div>
            </div>
            <p className={styles.serialNumber}>
              {user.subscription_card_serial_number || "Aucun numéro enregistré"}
            </p>
            <p className={styles.cardNote}>
              Le numéro est affiché tel qu’il figure dans les informations de votre compte.
            </p>
          </section>

          <section className={styles.details} aria-labelledby="details-title">
            <h2 id="details-title">Informations associées</h2>
            <dl className={styles.detailsList}>
              <div className={styles.detail}>
                <dt>Catégorie</dt>
                <dd>{category}</dd>
              </div>
              <div className={styles.detail}>
                <dt>{user.category === "student" ? "Établissement" : user.category === "employee" ? "Lieu de travail" : "Organisation"}</dt>
                <dd>{organization || "Non renseigné"}</dd>
              </div>
            </dl>
          </section>
        </>
      )}
    </main>
  );
}