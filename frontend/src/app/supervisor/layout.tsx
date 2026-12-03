export const instant = false;
import { LogoutButton } from "@/components/logout-button";
import { requireRole } from "@/lib/require-role";
import type { ReactNode } from "react";
import Link from "next/link";

export default async function SupervisorLayout({ children }: { children: ReactNode }) {
  await requireRole("supervisor");
  return (
    <div>
      <nav aria-label="Navigation superviseur">
        <ul>
          <li><Link href="/supervisor">Tableau de bord</Link></li>
          <li><Link href="/supervisor/reservations">Réservations</Link></li>
        </ul>
        <LogoutButton />
      </nav>
      {children}
    </div>
  );
}
