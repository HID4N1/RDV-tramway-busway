import { PlacesError, type Page, type Fields } from "../places/locations/places-api";

export type AgentLocation = { id: number; name: string; is_active: boolean };
export type Agent = { id: number; first_name: string; last_name: string; email: string; phone: string; is_active: boolean; locations: AgentLocation[] };
export type AgentPage = Page<Agent>;
export type AgentFields = Fields;

export async function agentsRequest<T>(path: string, options: { method?: "GET" | "POST" | "PATCH"; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/agents/${path}`, {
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
