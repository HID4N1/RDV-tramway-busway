import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import styles from "../login/login.module.css";
import ResetPasswordForm from "./reset-password-form";

export const metadata: Metadata = {
  title: "Réinitialiser le mot de passe | Casa Tramway & Busway",
  description: "Choisissez un nouveau mot de passe pour votre compte.",
};

export default function ResetPasswordPage() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="reset-password-title">
          <div className={styles.visual}>
            <Image
              src="/landing/images/login.jpg"
              alt="Sécurisez votre espace Casa Tramway"
              fill
              priority
              sizes="(max-width: 760px) 100vw, 45vw"
              className={styles.visualImage}
            />
            <div className={styles.visualContent}>
              <p className={styles.eyebrow}>Casa Tramway &amp; Busway</p>
              <h1>Choisissez un nouveau mot de passe</h1>
              <p>
                Utilisez un mot de passe sécurisé pour protéger votre compte.
              </p>
            </div>
          </div>

          <div className={styles.formPanel}>
            <div className={styles.formHeading}>
              <p className={styles.eyebrow}>Sécurité du compte</p>
              <h2 id="reset-password-title">Réinitialiser le mot de passe</h2>
              <p>Choisissez et confirmez votre nouveau mot de passe.</p>
            </div>

            <ResetPasswordForm />

            <div className={styles.links}>
              <Link href="/login">Retour à la connexion</Link>
              <Link href="/forgot-password">
                Demander un nouveau lien de réinitialisation
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
