import { PlacesError, type Page, type Fields } from "../places/locations/places-api";

export type ClientCategory = "student" | "employee";
export type Client = { id: number; first_name: string; last_name: string; email: string; phone: string; category: ClientCategory; educational_establishment: string; workplace: string; email_verified: boolean; is_active: boolean; date_joined: string; last_login: string | null };
export type ClientPage = Page<Client>;
export type ClientFields = Fields;

export async function clientsRequest<T>(path: string, options: { method?: "GET" | "POST" | "PATCH"; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/clients/${path}`, {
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
    for (const [key, value] of Object.entries(body)) if (key !== "detail") fields[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    throw new PlacesError(typeof body.detail === "string" ? body.detail : response.status === 400 ? "Please correct the highlighted fields." : "Request failed. Please try again.", fields);
  }
  return data as T;
}
