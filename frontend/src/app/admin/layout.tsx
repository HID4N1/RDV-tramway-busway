export const instant = false;
import { LogoutButton } from "@/components/logout-button";
import { requireRole } from "@/lib/require-role";
import type { ReactNode } from "react";
import Link from "next/link";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return (
    <div>
      <nav aria-label="Navigation administrateur">
        <ul>
          <li><Link href="/admin/dashboard">Tableau de bord</Link></li>
          <li><Link href="/admin/reservations">Réservations</Link></li>
        </ul>
        <LogoutButton />
      </nav>
      {children}
    </div>
  );
}
