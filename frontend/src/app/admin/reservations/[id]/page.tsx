import { Suspense } from "react";
import ReservationDetails from "./reservation-details";

export default async function ReservationDetailsPage({ params }: PageProps<"/admin/reservations/[id]">) {
  const { id } = await params;
  return <Suspense fallback={<main><h1>Reservation details</h1><p>Loading details…</p></main>}><ReservationDetails id={id} /></Suspense>;
}
