import Link from "next/link";
import styles from "./page.module.css";

export default function ClientReservationsPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>ESPACE CLIENT</p>
          <h1>Mes réservations</h1>
          <p className={styles.intro}>
            Retrouvez ici vos demandes de rendez-vous et leur suivi.
          </p>
        </div>
        <Link className={styles.primaryAction} href="/client/reservations/new">
          <span aria-hidden="true">+</span>
          Nouvelle réservation
        </Link>
      </header>

      <section className={styles.emptyState} aria-labelledby="empty-title">
        <div className={styles.emptyIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18M12 13v5M9.5 15.5h5" />
          </svg>
        </div>
        <p className={styles.emptyEyebrow}>SUIVI DES RENDEZ-VOUS</p>
        <h2 id="empty-title">Aucune réservation à afficher</h2>
        <p className={styles.emptyText}>
          Lorsque vous aurez créé une demande de rendez-vous, vous pourrez la retrouver et suivre son avancement ici.
        </p>
        <Link className={styles.secondaryAction} href="/client/reservations/new">
          Créer une réservation
          <span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}
