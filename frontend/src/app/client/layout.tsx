export const instant = false;
import { LogoutButton } from "@/components/logout-button";
import { requireRole } from "@/lib/require-role";
import type { ReactNode } from "react";
import Link from "next/link";

export default async function ClientLayout({ children }: { children: ReactNode }) {
  await requireRole("client");
  return (
    <div>
      <nav aria-label="Navigation client">
        <ul>
          <li><Link href="/client">Tableau de bord</Link></li>
          <li><Link href="/client/reservations">Réservations</Link></li>
          <li><Link href="/client/notifications">Notifications</Link></li>
        </ul>
        <LogoutButton />
      </nav>
      {children}
    </div>
  );
}
