"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { LogoutButton } from "@/components/logout-button";
import styles from "./admin-sidebar.module.css";

type IconName = "dashboard" | "users" | "places" | "calendar" | "reservations" | "missions" | "reports";
type NavLink = { label: string; href: string };
type NavGroup = { label: string; icon: IconName; children: NavLink[] };

const navigation: Array<(NavLink & { icon: IconName }) | NavGroup> = [
  { label: "Dashboard", href: "/admin/dashboard", icon: "dashboard" },
  { label: "User Management", icon: "users", children: [
    { label: "Agents", href: "/admin/agents" },
    { label: "Clients", href: "/admin/clients" },
  ] },
  { label: "Reservations", icon: "reservations", children: [
    { label: "All Reservations", href: "/admin/reservations" },
    { label: "Card Creation Requests", href: "/admin/reservations/card-creation-requests" },
  ] },
  { label: "Missions", icon: "missions", children: [
    { label: "All Missions", href: "/admin/missions" },
    { label: "Agent Assignments", href: "/admin/missions/agent-assignments" },
  ] },
  { label: "Places", icon: "places", children: [
    { label: "Locations", href: "/admin/places/locations" },
    { label: "Meeting Points", href: "/admin/places/meeting-points" },
  ] },
  { label: "Scheduling", icon: "calendar", children: [
    { label: "Schedules", href: "/admin/scheduling/schedules" },
    { label: "Booking Settings", href: "/admin/scheduling/booking-settings" },
  ] },
  { label: "Reports", icon: "reports", children: [
    { label: "Exports", href: "/admin/reports/exports" },
    { label: "Analytics", href: "/admin/reports/analytics" },
  ] },
];

// No icon package is installed; keep these small outline icons local.
const iconPaths: Record<IconName, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>,
  places: <><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12Z" /><circle cx="12" cy="9" r="2" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
  reservations: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  missions: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></>,
  reports: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
};

function Icon({ name }: { name: IconName }) {
  return <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]}</svg>;
}

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

function Group({ group, activeHref }: { group: NavGroup; activeHref: string | undefined }) {
  const [expanded, setExpanded] = useState(group.children.some((item) => item.href === activeHref));
  return (
    <li>
      <button type="button" className={styles.group} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        <Icon name={group.icon} />
        <span>{group.label}</span>
        <svg className={styles.chevron + (expanded ? " " + styles.chevronOpen : "")} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m5 6 3 3 3-3" /></svg>
      </button>
      {expanded && <ul className={styles.children}>
        {group.children.map((item) => <li key={item.href}>
          <Link href={item.href} className={styles.child + (activeHref === item.href ? " " + styles.active : "")} aria-current={activeHref === item.href ? "page" : undefined}>{item.label}</Link>
        </li>)}
      </ul>}
    </li>
  );
}

export function AdminSidebar() {
  const pathname = usePathname();
  const { user, status } = useAuth();
  const links = navigation.flatMap((item) => "children" in item ? item.children : [item]);
  const activeHref = links.filter((item) => matches(pathname, item.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim();
  const roleLabels: Record<string, string> = { admin: "Administrator", supervisor: "Supervisor", client: "Client" };

  return (
    <div className={styles.shell}>
      <div className={styles.brand}>RDVTRAMWAYBUSWAY</div>
      <nav className={styles.navigation} aria-label="Admin navigation">
        <ul className={styles.list}>
          {navigation.map((item) => "children" in item
            ? <Group key={item.label + ":" + pathname} group={item} activeHref={activeHref} />
            : <li key={item.href}><Link href={item.href} className={styles.direct + (activeHref === item.href ? " " + styles.active : "")} aria-current={activeHref === item.href ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></Link></li>)}
        </ul>
      </nav>
      <div className={styles.account}>
        <div className={styles.name}>{status === "loading" ? "Loading account…" : fullName || "Account"}</div>
        <div className={styles.role}>{status === "loading" ? "" : user?.role ? roleLabels[user.role] ?? user.role : ""}</div>
        <LogoutButton label="Log out" className={styles.logoutButton} showIcon />
      </div>
    </div>
  );
}
