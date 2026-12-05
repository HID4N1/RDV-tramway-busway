"use client";

import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/auth-context";
import styles from "./page.module.css";

type IconName =
  | "ticket" | "history" | "card" | "notifications" | "clock"
  | "check" | "cancel" | "building" | "stack" | "hourglass"
  | "approved" | "trophy" | "voided" | "tag" | "campus"
  | "idcard" | "bell" | "sync" | "plus" | "arrow";

function ShortcutIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    ticket: <><path d="M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6V5Z" /><path d="M13 8v2M13 14v2" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    card: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    cancel: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
    building: <path d="M4 21V5l8-2v18M12 9h8v12M2 21h20M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2" />,
    stack: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    hourglass: <><path d="M6 3h12M6 21h12M7 3c0 5 5 5 5 9s-5 4-5 9M17 3c0 5-5 5-5 9s5 4 5 9" /></>,
    approved: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
    trophy: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 7H4v2a4 4 0 0 0 4 4M17 7h3v2a4 4 0 0 1-4 4" /></>,
    voided: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
    tag: <><path d="M12 3H4a1 1 0 0 0-1 1v8l9 9 9-9-9-9Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
    campus: <><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" /></>,
    idcard: <><rect x="2" y="5" width="20" height="14" rx="3" /><circle cx="8" cy="11" r="2" /><path d="M5.5 16a3 3 0 0 1 5 0M14 10h4M14 14h4" /></>,
    bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17c0-1 2.5-2 2.5-8ZM10 21h4" /></>,
    sync: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

type Card = {
  icon: IconName;
  label: string;
  description: string;
  tone: string;
  value?: string | number;
};

const reservationStats: Card[] = [
  { icon: "stack", label: "Toutes", description: "Toutes les demandes de votre compte.", tone: "toneAll", value: 0 },
  { icon: "hourglass", label: "En attente", description: "En attente de traitement.", tone: "tonePending", value: 0 },
  { icon: "approved", label: "Confirmées", description: "Rendez-vous validés.", tone: "toneConfirmed", value: 0 },
  { icon: "trophy", label: "Terminées", description: "Rendez-vous réalisés.", tone: "toneDone", value: 0 },
  { icon: "voided", label: "Annulées", description: "Demandes annulées.", tone: "toneCancelled", value: 0 },
];

const sections = [
  {
    id: "history",
    tone: "toneDone",
    eyebrow: "Vos rendez-vous passés",
    title: "Mon historique",
    intro: "Gardez une trace de vos démarches passées, séparément de vos demandes en cours.",
    href: "/client/historique",
    action: "Consulter mon historique",
    cards: [
      { icon: "trophy" as const, label: "Terminées", description: "Les rendez-vous terminés.", tone: "toneDone" },
      { icon: "voided" as const, label: "Annulées", description: "Les rendez-vous annulés.", tone: "toneCancelled" },
    ],
    panelTitle: "Rendez-vous passés",
    panelText: "La date, le lieu et le statut de chaque rendez-vous.",
    columns: ["Date", "Horaire", "Lieu de rendez-vous", "Statut"],
    emptyIcon: "history" as const,
    emptyTitle: "Votre historique, au même endroit",
    emptyText: "Retrouvez vos rendez-vous terminés ou annulés dans la rubrique « Mon historique ».",
  },
  {
    id: "subscription",
    tone: "toneConfirmed",
    eyebrow: "Votre abonnement",
    title: "Mon abonnement",
    intro: "Consultez les informations d’abonnement associées à votre profil.",
    href: "/client/mysubscreption",
    action: "Voir mon abonnement",
    cards: [
      { icon: "tag" as const, label: "Catégorie", description: "Votre catégorie d’abonnement.", tone: "toneAll" },
      { icon: "campus" as const, label: "Établissement", description: "Votre établissement ou lieu de travail.", tone: "toneConfirmed" },
      { icon: "idcard" as const, label: "Numéro de carte", description: "Si vous l’avez renseigné.", tone: "toneDone" },
    ],
    panelTitle: "Informations de l’abonnement",
    panelText: "Les informations liées à votre profil.",
    emptyIcon: "card" as const,
    emptyTitle: "Vos informations d’abonnement",
    emptyText: "Ouvrez la rubrique « Mon abonnement » pour consulter le détail.",
  },
  {
    id: "notifications",
    tone: "tonePending",
    eyebrow: "Mises à jour",
    title: "Mes notifications",
    intro: "Restez au courant des informations utiles au suivi de votre compte et de vos rendez-vous.",
    href: "/client/notifications",
    action: "Consulter mes notifications",
    cards: [
      { icon: "bell" as const, label: "Compte", description: "Les informations importantes du compte.", tone: "tonePending" },
      { icon: "sync" as const, label: "Rendez-vous", description: "Les mises à jour sur vos rendez-vous.", tone: "toneConfirmed" },
    ],
    panelTitle: "Messages récents",
    panelText: "Les mises à jour concernant votre suivi.",
    emptyIcon: "notifications" as const,
    emptyTitle: "Vos notifications, au même endroit",
    emptyText: "Ouvrez la rubrique « Mes notifications » pour lire vos messages.",
  },
];

const shortcuts = [
  { label: "Réservations", target: "reservation-overview-title" },
  { label: "Historique", target: "history-title" },
  { label: "Abonnement", target: "subscription-title" },
  { label: "Notifications", target: "notifications-title" },
];

function StatCards({
  cards,
  label,
  showValue = false,
  isLoading = false,
}: {
  cards: Card[];
  label: string;
  showValue?: boolean;
  isLoading?: boolean;
}) {
  return (
    <ul className={styles.kpis} aria-label={label}>
      {cards.map((card) => (
        <li key={card.label} className={`${styles.kpi} ${styles[card.tone]}`}>
          <span className={styles.kpiIcon}>
            <ShortcutIcon name={card.icon} />
          </span>
          <span className={styles.kpiContent}>
            <span className={styles.kpiLabel}>{card.label}</span>
            <span className={styles.kpiDescription}>{card.description}</span>
          </span>
          {showValue && (
            <strong
              className={typeof card.value === "string" ? styles.kpiTextValue : styles.kpiValue}
              aria-live="polite"
            >
              {isLoading
                ? <span className={styles.kpiSkeleton} aria-label="Chargement" />
                : card.value ?? 0}
            </strong>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function ClientDashboardPage() {
  const { user, status } = useAuth();
  const isLoading = status === "loading";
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
    <main className={styles.dashboard}>
      <header className={styles.hero}>
        <Image
          className={styles.heroPhoto}
          src="/landing/images/Tram_Casabalnca.jpg"
          alt="Tramway de Casablanca"
          fill
          priority
          sizes="(max-width: 1120px) 100vw, 1120px"
        />
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            Votre espace client
          </p>
          <h1>
            {status === "loading"
              ? "Bienvenue !"
              : user?.first_name
                ? `Bonjour ${user.first_name}`
                : "Bienvenue dans votre espace client"}
          </h1>
          <p className={styles.intro}>
            Consultez vos rendez-vous et accédez facilement à toutes les informations utiles à votre compte.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryAction} href="/client/reservations/new">
              Prendre rendez-vous
              <ShortcutIcon name="arrow" />
            </Link>
          </div>
        </div>
      </header>

      <nav className={styles.lineMap} aria-label="Accès rapide">
        {shortcuts.map((shortcut, index) => (
          <a key={shortcut.target} href={`#${shortcut.target}`}>
            <span className={styles.stationNumber}>{String(index + 1).padStart(2, "0")}</span>
            <span>{shortcut.label}</span>
          </a>
        ))}
      </nav>

      <section
        className={`${styles.block} ${styles.toneAll}`}
        aria-labelledby="reservation-overview-title"
      >
        <header className={styles.blockHeader}>
          <div>
            <p className={styles.sectionEyebrow}>Votre activité</p>
            <h2 id="reservation-overview-title">Mes réservations</h2>
            <p className={styles.blockIntro}>
              Suivez vos demandes, leur statut et les rendez-vous à venir depuis une seule vue.
            </p>
          </div>
        </header>

        <StatCards cards={reservationStats} label="Indicateurs de réservation" showValue isLoading={isLoading} />

        <section className={styles.panel} aria-labelledby="recent-reservations-title">
          <header className={styles.panelHeader}>
            <div>
              <h3 id="recent-reservations-title">Toutes vos demandes</h3>
              <p>La date, le lieu et le statut de chaque demande.</p>
            </div>
            <Link href="/client/reservations" className={styles.textLink}>
              Tout afficher <ShortcutIcon name="arrow" />
            </Link>
          </header>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Horaire</th>
                  <th scope="col">Lieu de rendez-vous</th>
                  <th scope="col">Statut</th>
                  <th scope="col">
                    <span className={styles.visuallyHidden}>Détails</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={5}>
                    <div className={styles.empty} role="status">
                      <span className={styles.emptyIcon}>
                        <ShortcutIcon name="ticket" />
                      </span>
                      <h4>Retrouvez tous vos rendez-vous en un seul endroit</h4>
                      <p>
                        Chaque réservation sera présentée avec sa date, son horaire, son lieu et son statut.
                      </p>
                      <Link className={styles.newLink} href="/client/reservations/new">
                        Prendre rendez-vous <ShortcutIcon name="arrow" />
                      </Link>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </section>

      {sections.map((section) => (
        <section
          key={section.id}
          className={`${styles.block} ${styles[section.tone]}`}
          aria-labelledby={`${section.id}-title`}
        >
          <header className={styles.blockHeader}>
            <div>
              <p className={styles.sectionEyebrow}>{section.eyebrow}</p>
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              <p className={styles.blockIntro}>{section.intro}</p>
            </div>
          </header>

          <StatCards
            cards={section.id === "subscription"
              ? [
                  { icon: "tag" as const, label: "Catégorie", description: "Votre catégorie d’abonnement.", tone: "toneAll", value: isLoading ? "…" : category },
                  { icon: "campus" as const, label: "Établissement", description: "Votre établissement ou lieu de travail.", tone: "toneConfirmed", value: isLoading ? "…" : organization || "Non renseigné" },
                  { icon: "idcard" as const, label: "Numéro de carte", description: "Si vous l’avez renseigné.", tone: "toneDone", value: isLoading ? "…" : user?.subscription_card_serial_number || "Non renseigné" },
                ]
              : section.cards.map((card) => ({ ...card, value: 0 }))}
            label={section.title}
            showValue={section.id !== "notifications"}
            isLoading={isLoading}
          />

          <div className={styles.panel}>
            <header className={styles.panelHeader}>
              <div>
                <h3>{section.panelTitle}</h3>
                <p>{section.panelText}</p>
              </div>
            </header>

            {section.columns && (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      {section.columns.map((column) => (
                        <th key={column} scope="col">{column}</th>
                      ))}
                    </tr>
                  </thead>
                </table>
              </div>
            )}

            {section.id === "subscription" ? (
              <div className={`${styles.passArea} ${styles.divided}`}>
                <div className={styles.subscriptionImageWrap}>
                  <Image
                    className={styles.subscriptionCard}
                    src="/landing/images/Carte_Abbonement.jpg"
                    alt="Carte d’abonnement tramway et busway"
                    width={680}
                    height={420}
                  />
                </div>
                <div className={styles.passText}>
                  <span className={styles.passEyebrow}>Casa Tramway & Busway</span>
                  <h4>{section.emptyTitle}</h4>
                  <p>{section.emptyText}</p>
                  <Link href={section.href} className={styles.textLink}>
                    Consulter mon abonnement <ShortcutIcon name="arrow" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className={`${styles.empty} ${styles.divided}`}>
                <span className={styles.emptyIcon}>
                  <ShortcutIcon name={section.emptyIcon} />
                </span>
                <h4>{section.emptyTitle}</h4>
                <p>{section.emptyText}</p>
              </div>
            )}
          </div>
        </section>
      ))}

    </main>
  );
}