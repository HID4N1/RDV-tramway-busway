"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { LogoutButton } from "@/components/logout-button";
import styles from "./client-sidebar.module.css";

type IconName = "home" | "reservations" | "new" | "history" | "subscription" | "notifications" | "profile";
type NavLink = { label: string; href: string; icon: IconName };

const navigation: NavLink[] = [
  { label: "Tableau de bord", href: "/client/dashboard", icon: "home" },
  { label: "Mes réservations", href: "/client/reservations", icon: "reservations" },
  { label: "Nouvelle réservation", href: "/client/reservations/new", icon: "new" },
  { label: "Historique", href: "/client/historique", icon: "history" },
  { label: "Mon abonnement", href: "/client/mysubscreption", icon: "subscription" },
  { label: "Notifications", href: "/client/notifications", icon: "notifications" },
  { label: "Mon profil", href: "/client/profil", icon: "profile" },
];

const iconPaths: Record<IconName, ReactNode> = {
  home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></>,
  reservations: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  new: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  subscription: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {iconPaths[name]}
    </svg>
  );
}

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function ClientSidebar() {
  const pathname = usePathname();
  const { user, status } = useAuth();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const menuOpen = openForPath === pathname;
  const activeHref = navigation
    .filter((item) => matches(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim();

  return (
    <div className={styles.shell} data-open={menuOpen}>
      <div className={styles.header}>
        <div className={styles.brand}>RDVTRAMWAYBUSWAY</div>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-controls="client-navigation"
          aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
          onClick={() => setOpenForPath(menuOpen ? null : pathname)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {menuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </div>
      <nav id="client-navigation" className={styles.navigation} aria-label="Navigation client">
        <ul className={styles.list}>
          {navigation.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={styles.link + (activeHref === item.href ? " " + styles.active : "")}
                aria-current={activeHref === item.href ? "page" : undefined}
                onClick={() => setOpenForPath(null)}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.account}>
        <div className={styles.name}>
          {status === "loading" ? "Chargement du compte…" : fullName || "Mon compte"}
        </div>
        <div className={styles.role}>Client</div>
        <LogoutButton label="Se déconnecter" className={styles.logoutButton} showIcon />
      </div>
    </div>
  );
}
