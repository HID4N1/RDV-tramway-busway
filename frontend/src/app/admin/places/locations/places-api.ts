export type Location = { id: number; name: string; address: string; description: string; is_active: boolean };
export type MeetingPoint = { id: number; location: number; location_name: string; name: string; address: string; latitude: number; longitude: number; description: string; is_active: boolean };
export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type Fields = Record<string, string[]>;

export class PlacesError extends Error {
  constructor(message: string, public fields: Fields = {}) { super(message); }
}

export async function placesRequest<T>(path: string, options: { method?: "GET" | "POST" | "PATCH"; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/places/${path}`, {
      method: options.method ?? "GET",
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new PlacesError("Connection failed. Please try again.");
  }
  let data: unknown;
  try { data = await response.json(); } catch { throw new PlacesError("Unexpected server response."); }
  if (!response.ok) {
    const body = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
    const fields: Fields = {};
    for (const [key, value] of Object.entries(body)) {
      if (key !== "detail") fields[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    }
    throw new PlacesError(typeof body.detail === "string" ? body.detail : response.status === 400 ? "Please correct the highlighted fields." : "Request failed. Please try again.", fields);
  }
  return data as T;
}
