import Link from "next/link";

export default function Page() {
  return (
    <main>
      <h1>Mot de passe oublié</h1>
      <p><Link href="/login">Retour à la connexion</Link></p>
    </main>
  );
}
