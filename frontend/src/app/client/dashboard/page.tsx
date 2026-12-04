"use client";

import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import styles from "./page.module.css";

const shortcuts = [
  {
    title: "Nouvelle réservation",
    description: "Choisissez un créneau pour demander votre rendez-vous.",
    href: "/client/reservations/new",
    icon: "calendar",
  },
  {
    title: "Mes réservations",
    description: "Retrouvez et suivez vos demandes de rendez-vous.",
    href: "/client/reservations",
    icon: "ticket",
  },
  {
    title: "Historique",
    description: "Consultez l’historique de vos rendez-vous.",
    href: "/client/historique",
    icon: "history",
  },
  {
    title: "Mon abonnement",
    description: "Accédez aux informations de votre abonnement.",
    href: "/client/mysubscreption",
    icon: "card",
  },
] as const;

function ShortcutIcon({ name }: { name: (typeof shortcuts)[number]["icon"] }) {
  const paths = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M12 13v5M9.5 15.5h5" /></>,
    ticket: <><path d="M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6V5Z" /><path d="M13 8v2M13 14v2" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    card: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  };

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function ClientDashboardPage() {
  const { user, status } = useAuth();

  return (
    <main className={styles.dashboard}>
      <header className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            VOTRE ESPACE CLIENT
          </p>
          <h1>
            {status === "loading"
              ? "Bienvenue !"
              : user?.first_name
                ? `Bonjour ${user.first_name} !`
                : "Bienvenue dans votre espace client"}
          </h1>
          <p className={styles.intro}>
            Retrouvez vos services essentiels et préparez votre prochain rendez-vous en quelques étapes.
          </p>
          <Link className={styles.primaryAction} href="/client/reservations/new">
            Prendre rendez-vous
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <svg viewBox="0 0 280 220" fill="none">
            <circle cx="142" cy="111" r="92" fill="currentColor" opacity=".08" />
            <circle cx="142" cy="111" r="70" stroke="currentColor" strokeWidth="1.5" opacity=".25" />
            <path d="M37 157c31-39 49-72 91-72 36 0 49 37 88 37 18 0 33-9 49-25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 10" opacity=".72" />
            <rect x="94" y="58" width="104" height="100" rx="18" fill="currentColor" opacity=".14" />
            <rect x="105" y="70" width="82" height="74" rx="12" fill="currentColor" opacity=".86" />
            <path d="M105 91h82M119 70v20M173 70v20" stroke="#984b00" strokeWidth="4" strokeLinecap="round" />
            <path d="M126 111h13M153 111h13M126 126h13M153 126h13" stroke="#984b00" strokeWidth="5" strokeLinecap="round" />
            <circle cx="105" cy="157" r="9" fill="currentColor" />
            <circle cx="187" cy="157" r="9" fill="currentColor" />
            <circle cx="225" cy="63" r="15" fill="currentColor" opacity=".22" />
            <path d="m219 63 4 4 8-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </header>

      <section className={styles.section} aria-labelledby="shortcuts-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.sectionEyebrow}>ACCÈS RAPIDE</p>
            <h2 id="shortcuts-title">Tout ce dont vous avez besoin</h2>
            <p className={styles.sectionDescription}>Choisissez une rubrique pour continuer.</p>
          </div>
          <Link className={styles.textLink} href="/client/notifications">
            Toutes les notifications
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className={styles.shortcuts}>
          {shortcuts.map((shortcut) => (
            <Link className={styles.shortcut} href={shortcut.href} key={shortcut.href}>
              <span className={styles.icon}><ShortcutIcon name={shortcut.icon} /></span>
              <span className={styles.shortcutText}>
                <span className={styles.shortcutTitle}>{shortcut.title}</span>
                <span className={styles.description}>{shortcut.description}</span>
              </span>
              <span className={styles.arrow} aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>

      <aside className={styles.notice}>
        <div className={styles.noticeIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M9.6 9a2.5 2.5 0 1 1 4.3 1.7c-1.1 1.1-1.9 1.4-1.9 3M12 17.5v.1" />
          </svg>
        </div>
        <div className={styles.noticeText}>
          <p className={styles.noticeEyebrow}>UN BESOIN ?</p>
          <h2>Restez informé à chaque étape</h2>
          <p>Les informations liées à votre compte sont regroupées dans vos notifications.</p>
        </div>
        <Link href="/client/notifications" className={styles.noticeLink}>
          Consulter mes notifications
          <span aria-hidden="true">→</span>
        </Link>
      </aside>
    </main>
  );
}
