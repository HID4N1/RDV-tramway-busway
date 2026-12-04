import Link from "next/link";
import styles from "../reservations/page.module.css";

export default function ClientHistoryPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>ESPACE CLIENT</p>
          <h1>Historique</h1>
          <p className={styles.intro}>
            Retrouvez ici vos rendez-vous passés.
          </p>
        </div>
        <Link className={styles.primaryAction} href="/client/reservations">
          Mes réservations
        </Link>
      </header>

      <section className={styles.emptyState} aria-labelledby="history-empty-title">
        <div className={styles.emptyIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
            <path d="M3 3v5h5M12 7v5l3 2" />
          </svg>
        </div>
        <p className={styles.emptyEyebrow}>VOS RENDEZ-VOUS PASSÉS</p>
        <h2 id="history-empty-title">Aucun rendez-vous dans l’historique</h2>
        <p className={styles.emptyText}>
          Les rendez-vous terminés ou annulés apparaîtront ici.
        </p>
        <Link className={styles.secondaryAction} href="/client/reservations">
          Consulter mes réservations
          <span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}