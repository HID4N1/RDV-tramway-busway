"use client";

import { useEffect, useState } from "react";

import styles from "./footer.module.css";

export default function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > 300);
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!visible) {
    return null;
  }

  return (
    <button
      type="button"
      className={`${styles["scroll-to-top-btn"]} ${styles["scroll-to-top-btn-visible"]}`}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Retour en haut de page"
      title="Retour en haut de page"
    >
      <span className={styles["scroll-to-top-icon"]} aria-hidden="true">
        ↑
      </span>
    </button>
  );
}
