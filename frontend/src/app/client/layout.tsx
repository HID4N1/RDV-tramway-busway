import type { ReactNode } from "react";
import Link from "next/link";

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <nav aria-label="Navigation client">
        <ul>
          <li><Link href="/client">Tableau de bord</Link></li>
          <li><Link href="/client/reservations">Réservations</Link></li>
          <li><Link href="/client/notifications">Notifications</Link></li>
        </ul>
      </nav>
      {children}
    </div>
  );
}
