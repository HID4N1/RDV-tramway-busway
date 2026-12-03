import Image from "next/image";
import Link from "next/link";

import ScrollToTopButton from "./scroll-to-top-button";
import styles from "./footer.module.css";

export default function Footer() {
  return (
    <>
      <footer className={styles["footer-container"]}>
        <div className={styles["footer-wrapper"]}>
          <div className={styles["footer-content"]}>
            <section
              className={styles["footer-brand-section"]}
              aria-label="À propos du service"
            >
              <Image
                src="/landing/images/Logo_Casa_Tram-Bus.png"
                alt="Casa Tramway et Busway"
                width={210}
                height={80}
                className={styles["footer-logo"]}
              />
              <p className={styles["footer-brand-text"]}>
                Préparez votre demande de renouvellement d’abonnement Casa
                Tramway ou Busway en ligne.
              </p>
              <div className={styles["footer-trust-list"]}>
                <span>Service de réservation à Casablanca</span>
                <span>Confirmation par notre équipe</span>
                <span>Informations claires à chaque étape</span>
              </div>
            </section>

            <section className={styles["footer-section"]}>
              <h2 className={styles["footer-section-title"]}>Besoin d’aide ?</h2>
              <p className={styles["footer-section-copy"]}>
                Consultez les étapes de réservation et les réponses aux
                questions fréquentes.
              </p>
              <Link href="/register" className={styles["footer-cta"]}>
                Préparer une réservation
              </Link>
            </section>

            <nav className={styles["footer-section"]} aria-label="Liens utiles">
              <h2 className={styles["footer-section-title"]}>Liens utiles</h2>
              <div className={styles["footer-links"]}>
                <Link
                  href="/#how-it-works"
                  className={styles["footer-link"]}
                >
                  Comment ça marche
                </Link>
                <Link href="/#faq" className={styles["footer-link"]}>
                  Questions fréquentes
                </Link>
                <Link href="/login" className={styles["footer-link"]}>
                  Se connecter
                </Link>
              </div>
            </nav>
          </div>

          <div className={styles["footer-bottom"]}>
            <p className={styles["footer-copyright"]}>
              © Service de réservation Casa Tramway/Busway.
            </p>
            <p className={styles["footer-powered-by"]}>
              Réservation en ligne
            </p>
          </div>
        </div>
      </footer>
      <ScrollToTopButton />
    </>
  );
}
