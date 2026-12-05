import { placesRequest, type Location, type MeetingPoint, type Page, type Fields } from "../places/locations/places-api";

export type { Location, MeetingPoint, Page, Fields };
export type Schedule = { id: number; meeting_point: number; weekdays: number[]; start_time: string; end_time: string; capacity: number; valid_from: string; valid_until: string | null; is_active: boolean };
export type DateChange = { id: number; schedule: number; date: string; is_closed: boolean; start_time_override: string | null; end_time_override: string | null; capacity_override: number | null; reason: string };
export type BookingSettings = { booking_horizon_days: number; next_day_cutoff_time: string };
export type Availability = { reference: string; date: string; start_time: string; end_time: string; capacity: number; schedule: number; meeting_point: number; location: number };

export class SchedulingError extends Error {
  constructor(message: string, public fields: Fields = {}) { super(message); }
}

export async function request<T>(path: string, options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/scheduling/${path}`, {
      method: options.method ?? "GET", headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined, cache: "no-store", signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new SchedulingError("Connection failed. Please try again.");
  }
  if (response.status === 204) return undefined as T;
  let data: unknown;
  try { data = await response.json(); } catch { throw new SchedulingError("Unexpected server response."); }
  if (!response.ok) {
    const body = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
    const fields: Fields = {};
    for (const [key, value] of Object.entries(body)) if (key !== "detail") fields[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    const first = Object.values(fields).flat()[0];
    throw new SchedulingError(typeof body.detail === "string" ? body.detail : first || "Request failed. Please try again.", fields);
  }
  return data as T;
}

async function allPages<T>(path: string, loader: (path: string) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const separator = path.includes("?") ? "&" : "?";
    const result = await loader(`${path}${separator}page=${page}`);
    items.push(...result.results);
    if (!result.next) return items;
    page += 1;
  }
}

export const allLocations = () => allPages<Location>("locations/", placesRequest);
export const allPoints = () => allPages<MeetingPoint>("meeting-points/", placesRequest);
export const allDateChanges = (schedule: number) => allPages<DateChange>(`schedule-exceptions/?schedule=${schedule}`, request);
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
