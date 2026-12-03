import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import styles from "../login/login.module.css";
import ForgotPasswordForm from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié | Casa Tramway & Busway",
  description: "Demandez la récupération de votre compte Casa Tramway.",
};

export default function ForgotPasswordPage() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="forgot-password-title">
          <div className={styles.visual}>
            <Image
              src="/landing/images/login.jpg"
              alt="Récupérez l’accès à votre espace Casa Tramway"
              fill
              priority
              sizes="(max-width: 760px) 100vw, 45vw"
              className={styles.visualImage}
            />
            <div className={styles.visualContent}>
              <p className={styles.eyebrow}>Casa Tramway &amp; Busway</p>
              <h1>Retrouvez l’accès à votre compte</h1>
              <p>
                Indiquez l’adresse e-mail associée à votre espace client.
              </p>
            </div>
          </div>

          <div className={styles.formPanel}>
            <div className={styles.formHeading}>
              <p className={styles.eyebrow}>Récupération du compte</p>
              <h2 id="forgot-password-title">Mot de passe oublié ?</h2>
              <p>
                Nous vous aiderons à réinitialiser votre mot de passe.
              </p>
            </div>

            <ForgotPasswordForm />

            <div className={styles.links}>
              <Link href="/login">Retour à la connexion</Link>
              <p>
                Vous n’avez pas encore de compte ?{" "}
                <Link href="/register">Créer un compte</Link>
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
