import { Suspense } from "react";

export default function ReservationDetailsPage({ params }: PageProps<"/supervisor/reservations/[id]">) {
  return (
    <main>
      <h1>Détails de la réservation</h1>
      <Suspense fallback={<p>Chargement de la réservation…</p>}>
        <ReservationId params={params} />
      </Suspense>
    </main>
  );
}

async function ReservationId({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <p>Identifiant de la réservation : {id}</p>;
}
