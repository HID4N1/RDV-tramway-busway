import Link from "next/link";
import styles from "../reservations/page.module.css";

export default function ClientNotificationsPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>ESPACE CLIENT</p>
          <h1>Notifications</h1>
          <p className={styles.intro}>
            Retrouvez les mises à jour concernant vos rendez-vous et votre compte.
          </p>
        </div>
        <Link className={styles.primaryAction} href="/client/reservations">
          Mes réservations
        </Link>
      </header>

      <section className={styles.emptyState} aria-labelledby="notifications-empty-title">
        <div className={styles.emptyIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
          </svg>
        </div>
        <p className={styles.emptyEyebrow}>ACTUALITÉS DE VOTRE COMPTE</p>
        <h2 id="notifications-empty-title">Vos notifications seront affichées ici</h2>
        <p className={styles.emptyText}>
          Les informations importantes liées à vos rendez-vous et à votre compte seront regroupées sur cette page.
        </p>
        <Link className={styles.secondaryAction} href="/client/reservations">
          Consulter mes réservations
          <span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}