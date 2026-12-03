import type { ReactNode } from "react";
import Link from "next/link";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <nav aria-label="Navigation administrateur">
        <ul>
          <li><Link href="/admin/dashboard">Tableau de bord</Link></li>
          <li><Link href="/admin/reservations">Réservations</Link></li>
        </ul>
      </nav>
      {children}
    </div>
  );
}
