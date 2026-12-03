import type { ReactNode } from "react";
import Link from "next/link";

export default function SupervisorLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <nav aria-label="Navigation superviseur">
        <ul>
          <li><Link href="/supervisor">Tableau de bord</Link></li>
          <li><Link href="/supervisor/reservations">Réservations</Link></li>
        </ul>
      </nav>
      {children}
    </div>
  );
}
