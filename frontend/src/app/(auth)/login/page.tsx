import Link from "next/link";

export default function Page() {
  return (
    <main>
      <h1>Se connecter</h1>
      <p>Connexion pour les clients, administrateurs et superviseurs.</p>
      <p><Link href="/register">Créer un compte client</Link></p>
      <p><Link href="/forgot-password">Mot de passe oublié</Link></p>
    </main>
  );
}
