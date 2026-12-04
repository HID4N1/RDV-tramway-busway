export const instant = false;
import { Suspense, type ReactNode } from "react";
import { ClientSidebar } from "@/components/client-sidebar";
import { requireRole } from "@/lib/require-role";
import styles from "./layout.module.css";

export default async function ClientLayout({ children }: { children: ReactNode }) {
  await requireRole("client");
  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <Suspense fallback={null}><ClientSidebar /></Suspense>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
