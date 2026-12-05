import { Suspense } from "react";
import ReservationsTable from "./reservations-table";

export default function AdminReservationsPage() {
  return <Suspense fallback={<main><h1>Reservations</h1><p>Loading reservations…</p></main>}><ReservationsTable /></Suspense>;
}
