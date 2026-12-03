import Link from "next/link";

export default function Page() {
  return (
    <main>
      <h1>reservations</h1>
      <Link href="/client/reservations/new">Nouvelle réservation</Link>
    </main>
  );
}
