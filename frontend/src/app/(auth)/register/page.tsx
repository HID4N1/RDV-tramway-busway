import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import RegisterForm from "./register-form";
import styles from "../login/login.module.css";

export const metadata: Metadata = {
  title: "Créer un compte | Casa Tramway & Busway",
  description: "Créez un compte pour préparer vos réservations Casa Tramway.",
};

export default function RegisterPage() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="register-title">
          <div className={styles.visual}>
            <Image
              src="/landing/images/login.jpg"
              alt="Préparez votre rendez-vous Casa Tramway"
              fill
              priority
              sizes="(max-width: 760px) 100vw, 45vw"
              className={styles.visualImage}
            />
            <div className={styles.visualContent}>
              <p className={styles.eyebrow}>Casa Tramway &amp; Busway</p>
              <h1>Créez votre espace client</h1>
              <p>
                Un compte vous permettra de préparer et suivre vos demandes de
                rendez-vous.
              </p>
            </div>
          </div>

          <div className={styles.formPanel}>
            <div className={styles.formHeading}>
              <p className={styles.eyebrow}>Nouvel utilisateur</p>
              <h2 id="register-title">Créer un compte</h2>
              <p>Renseignez vos informations pour commencer.</p>
            </div>

            <RegisterForm />

            <div className={styles.links}>
              <p>
                Vous avez déjà un compte ? <Link href="/login">Se connecter</Link>
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
