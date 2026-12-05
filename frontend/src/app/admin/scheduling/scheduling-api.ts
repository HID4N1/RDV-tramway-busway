import type { Fields, Page } from "../places/locations/places-api";

export type { Fields, Page };
export type Timeslot = { id: number; start_time: string; end_time: string; is_active: boolean };
export type BlockedDate = { id: number; date: string; reason: string };
export type BookingSettings = { booking_horizon_days: number; next_day_cutoff_time: string; max_reservations: number };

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

export async function allPages<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const result = await request<Page<T>>(`${path}?page=${page}`);
    items.push(...result.results);
    if (!result.next) return items;
    page += 1;
  }
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
