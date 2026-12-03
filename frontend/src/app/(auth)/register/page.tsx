import Link from "next/link";

export default function Page() {
  return (
    <main>
      <h1>Créer un compte client</h1>
      <p><Link href="/login">Déjà inscrit ? Se connecter</Link></p>
    </main>
  );
}
