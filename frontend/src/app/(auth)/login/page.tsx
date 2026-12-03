import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import LoginForm from "./login-form";
import styles from "./login.module.css";

export const metadata: Metadata = {
  title: "Se connecter | Casa Tramway & Busway",
  description: "Connectez-vous à votre compte de réservation Casa Tramway.",
};

export default function LoginPage() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="login-title">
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
              <h1>Ravi de vous revoir</h1>
              <p>
                Connectez-vous pour suivre vos demandes et préparer votre
                prochain rendez-vous.
              </p>
            </div>
          </div>

          <div className={styles.formPanel}>
            <div className={styles.formHeading}>
              <p className={styles.eyebrow}>Votre espace</p>
              <h2 id="login-title">Se connecter</h2>
              <p>Entrez les identifiants associés à votre compte.</p>
            </div>

            <LoginForm />

            <div className={styles.links}>
              <Link href="/forgot-password">Mot de passe oublié ?</Link>
              <p>
                Vous n’avez pas encore de compte ?{" "}
                <Link href="/register">Créer un compte</Link>
              </p>
              <Link href="/">Retour à l’accueil</Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
