export const instant = false;
import { Suspense, type ReactNode } from "react";
import { AdminSidebar } from "@/components/admin-sidebar";
import { requireRole } from "@/lib/require-role";
import styles from "./layout.module.css";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <Suspense fallback={null}><AdminSidebar /></Suspense>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
