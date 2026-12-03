import Image from "next/image";
import Link from "next/link";

import Footer from "@/components/landing/footer";
import Header from "@/components/landing/header";
import styles from "./page.module.css";

const trustBadges = [
  "Réservation simple, sans file d’attente",
  "Confirmation avant le rendez-vous",
  "Service à Casablanca",
];

const steps = [
  {
    title: "Remplissez le formulaire",
    text: "Indiquez vos coordonnées et les informations nécessaires à votre demande.",
  },
  {
    title: "Choisissez votre rendez-vous",
    text: "Précisez le créneau qui vous convient pour le renouvellement.",
  },
  {
    title: "Recevez une confirmation",
    text: "Notre équipe vous contacte pour vérifier les informations de votre demande.",
  },
  {
    title: "Finalisez votre renouvellement",
    text: "Présentez-vous au rendez-vous confirmé avec les éléments demandés.",
  },
];

const benefits = [
  {
    title: "Un parcours plus simple",
    text: "Préparez votre demande en ligne avant votre rendez-vous.",
  },
  {
    title: "Un rendez-vous organisé",
    text: "Choisissez vos disponibilités et attendez la confirmation de l’équipe.",
  },
  {
    title: "Un suivi clair",
    text: "Retrouvez les étapes de votre demande sans ambiguïté.",
  },
];

const faqs = [
  {
    question: "Comment réserver un rendez-vous ?",
    answer:
      "Créez un compte ou connectez-vous, puis suivez les étapes du formulaire de réservation.",
  },
  {
    question: "Ma réservation est-elle confirmée immédiatement ?",
    answer:
      "Non. L’équipe doit vérifier votre demande et vous confirmer le rendez-vous.",
  },
  {
    question: "Que dois-je apporter au rendez-vous ?",
    answer:
      "Les éléments à présenter dépendent de votre situation. Ils vous seront précisés lors de la confirmation.",
  },
];

export default function HomePage() {
  return (
    <div className={styles["landing-page"]}>
      <Header />

      <main className={styles["landing-main"]}>
        <section
          className={styles["landing-hero"]}
          aria-labelledby="hero-title"
        >
          <div
            className={`${styles["landing-container"]} ${styles["hero-grid"]}`}
          >
            <div className={styles["hero-copy"]}>
              <p className={styles.eyebrow}>Casa Tramway &amp; Busway</p>
              <h1 id="hero-title">
                Renouvelez votre abonnement plus simplement
              </h1>
              <p className={styles["hero-subtext"]}>
                Préparez votre demande de rendez-vous en ligne et recevez une
                confirmation de notre équipe.
              </p>

              <div className={styles["hero-actions"]}>
                <Link href="/register" className={styles["primary-cta"]}>
                  Créer une réservation
                </Link>
                <a
                  href="#how-it-works"
                  className={styles["secondary-cta"]}
                >
                  Découvrir les étapes
                </a>
              </div>

              <div className={styles["hero-trust-row"]}>
                {trustBadges.slice(0, 2).map((badge) => (
                  <span key={badge}>{badge}</span>
                ))}
              </div>
            </div>

            <div className={styles["hero-visual"]}>
              <div className={styles["hero-card"]}>
                <div className={styles["visual-topline"]}>
                  <Image
                    src="/landing/images/Logo_Casa_Tram-Bus.png"
                    alt="Casa Tramway et Busway"
                    width={160}
                    height={60}
                  />
                  <span>Service de réservation</span>
                </div>
                <Image
                  src="/landing/images/Carte_Abbonement.jpg"
                  alt="Carte d’abonnement Casa Tramway"
                  width={1000}
                  height={640}
                  priority
                  className={styles["subscription-card-image"]}
                />
              </div>
            </div>
          </div>
        </section>

        <section
          className={styles["trust-strip"]}
          aria-label="Nos engagements"
        >
          <div
            className={`${styles["landing-container"]} ${styles["trust-grid"]}`}
          >
            {trustBadges.map((badge) => (
              <div className={styles["trust-item"]} key={badge}>
                <span aria-hidden="true">✓</span>
                <span>{badge}</span>
              </div>
            ))}
          </div>
        </section>

        <section
          className={`${styles["landing-section"]} ${styles["how-section"]}`}
          id="how-it-works"
        >
          <div className={styles["landing-container"]}>
            <div className={styles["section-heading"]}>
              <p className={styles["section-kicker"]}>Comment ça marche</p>
              <h2>Votre réservation en quelques étapes</h2>
              <p>
                Suivez le parcours et attendez la confirmation de votre
                rendez-vous.
              </p>
            </div>

            <div className={styles["steps-grid"]}>
              {steps.map((step, index) => (
                <article className={styles["step-card"]} key={step.title}>
                  <div className={styles["step-icon"]} aria-hidden="true">
                    {index + 1}
                  </div>
                  <span className={styles["step-number"]}>
                    Étape {index + 1}
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          className={`${styles["landing-section"]} ${styles["benefits-section"]}`}
        >
          <div className={styles["landing-container"]}>
            <div className={styles["section-heading"]}>
              <p className={styles["section-kicker"]}>Les avantages</p>
              <h2>Un service pensé pour vous</h2>
              <p>Les informations utiles sont réunies au même endroit.</p>
            </div>

            <div className={styles["benefits-grid"]}>
              {benefits.map((benefit) => (
                <article className={styles["benefit-card"]} key={benefit.title}>
                  <div className={styles["benefit-icon"]} aria-hidden="true">
                    ✓
                  </div>
                  <h3>{benefit.title}</h3>
                  <p>{benefit.text}</p>
                </article>
              ))}
            </div>

            <div className={styles["benefits-closing"]}>
              <p>Prêt à préparer votre demande ?</p>
              <Link href="/register" className={styles["inline-cta"]}>
                Commencer ma réservation
              </Link>
            </div>
          </div>
        </section>

        <section
          className={`${styles["landing-section"]} ${styles["student-section"]}`}
        >
          <div
            className={`${styles["landing-container"]} ${styles["student-panel"]}`}
          >
            <div>
              <p className={styles["section-kicker"]}>Besoin d’aide ?</p>
              <h2>Notre équipe vous accompagne</h2>
            </div>
            <div>
              <p className={styles["student-subtitle"]}>
                Une confirmation avant votre rendez-vous
              </p>
              <p>
                Après l’envoi de votre demande, notre équipe vous contacte pour
                vérifier les informations et confirmer les prochaines étapes.
              </p>
            </div>
          </div>
        </section>

        <section
          className={`${styles["landing-section"]} ${styles["faq-section"]}`}
          id="faq"
        >
          <div
            className={`${styles["landing-container"]} ${styles["faq-layout"]}`}
          >
            <div>
              <p className={styles["section-kicker"]}>FAQ</p>
              <h2>Questions fréquentes</h2>
              <p>Quelques réponses pour préparer votre rendez-vous.</p>
            </div>

            <div className={styles["faq-list"]}>
              {faqs.map((faq) => (
                <details key={faq.question}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles["final-cta-section"]}>
          <div
            className={`${styles["landing-container"]} ${styles["final-cta-panel"]}`}
          >
            <h2>Votre prochaine étape commence ici</h2>
            <p>
              Connectez-vous ou créez un compte pour préparer votre réservation.
            </p>
            <Link href="/register" className={styles["primary-cta"]}>
              Créer un compte
            </Link>
            <span>La réservation sera confirmée par notre équipe.</span>
          </div>
        </section>
      </main>

      <Link
        href="/register"
        className={styles["mobile-sticky-cta"]}
      >
        Réserver un rendez-vous
      </Link>

      <Footer />
    </div>
  );
}
