export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type Reservation = {
  id: number; reference: string; client_name: string; appointment_type: "RENEWAL" | "DOCUMENT_COLLECTION" | "CARD_DELIVERY";
  location: number; location_name: string; meeting_point: number; meeting_point_name: string;
  appointment_date: string; timeslot: number; timeslot_start: string; timeslot_end: string;
  status: "BOOKED" | "COMPLETED" | "CANCELLED"; assignment: "ASSIGNED" | "UNASSIGNED";
  booking_source: string; created_at: string;
};
export type ReservationDetail = Reservation & {
  personal_information: { first_name: string; last_name: string; email: string; phone: string; category: string; educational_establishment?: string; workplace?: string };
  subscription_card_serial_number: string | null; original_collection: number | null; original_collection_reference?: string | null;
  cancellation_reason: string; completed_at: string | null; cancelled_at: string | null;
  processed_by: number | null; processed_by_name: string | null; updated_at: string; has_request_image: boolean;
};

export class ReservationApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function reservationsRequest<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api/admin/reservations/${path}`, { cache: "no-store", signal }); }
  catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ReservationApiError("Connection failed. Please try again.", 0);
  }
  let data: unknown;
  try { data = await response.json(); } catch { throw new ReservationApiError("Unexpected server response.", response.status); }
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? (data as { detail: unknown }).detail : undefined;
    throw new ReservationApiError(typeof detail === "string" ? detail : "Request failed. Please try again.", response.status);
  }
  return data as T;
}

export const typeLabels: Record<Reservation["appointment_type"], string> = {
  RENEWAL: "Renewal", DOCUMENT_COLLECTION: "Document collection", CARD_DELIVERY: "Card delivery",
};
export const statusLabels: Record<Reservation["status"], string> = {
  BOOKED: "Booked", COMPLETED: "Completed", CANCELLED: "Cancelled",
};
export function dateLabel(value: string) {
  const date = new Date(`${value}T12:00:00+01:00`);
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Casablanca" }).format(date);
}
export function timestampLabel(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date(value));
}
export function slotLabel(start: string, end: string) { return `${start.slice(0, 5)}–${end.slice(0, 5)}`; }
