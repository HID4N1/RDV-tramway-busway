"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type Location, type MeetingPoint, placesRequest } from "../places/locations/places-api";
import { dateLabel, reservationsRequest, slotLabel, statusLabels, timestampLabel, typeLabels, type Page, type Reservation, ReservationApiError } from "./reservations-api";
import styles from "./reservations.module.css";

const keys = ["search", "date_from", "date_until", "location", "meeting_point", "appointment_type", "status", "assignment", "booking_source"] as const;
type FilterKey = typeof keys[number];

export default function ReservationsTable() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const [searchInput, setSearchInput] = useState(searchParams.get("search") ?? "");
  const [data, setData] = useState<Page<Reservation> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReservationApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const [locations, setLocations] = useState<Location[]>([]);
  const [points, setPoints] = useState<MeetingPoint[]>([]);
  const [placesError, setPlacesError] = useState("");
  const location = searchParams.get("location") ?? "";
  const hasFilters = keys.some((key) => !!searchParams.get(key));
  const searchPending = searchInput.trim() !== (searchParams.get("search") ?? "");

  function update(key: FilterKey | "page", value: string) {
    const next = new URLSearchParams(queryString);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "location") next.delete("meeting_point");
    router.replace(`/admin/reservations${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  useEffect(() => {
    const restoreSearch = () => setSearchInput(new URLSearchParams(window.location.search).get("search") ?? "");
    window.addEventListener("popstate", restoreSearch);
    return () => window.removeEventListener("popstate", restoreSearch);
  }, []);
  useEffect(() => {
    if (!searchPending) return;
    const timer = setTimeout(() => update("search", searchInput.trim()), 350);
    return () => clearTimeout(timer);
    // URL updates are deliberately delayed until typing stops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, queryString]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(queryString);
    if (!params.has("page")) params.set("page", "1");
    queueMicrotask(() => { if (!controller.signal.aborted) { setLoading(true); setError(null); } });
    reservationsRequest<Page<Reservation>>(`list?${params}`, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setData(result); setLoading(false); } })
      .catch((reason) => { if (!controller.signal.aborted) { setError(reason); setData(null); setLoading(false); } });
    return () => controller.abort();
  }, [queryString, retry]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const all: Location[] = [];
        let next: string | null = "locations/?page=1";
        while (next) {
          const result: Page<Location> = await placesRequest<Page<Location>>(next, { signal: controller.signal });
          all.push(...result.results);
          next = result.next ? `locations/?page=${new URL(result.next).searchParams.get("page")}` : null;
        }
        if (!controller.signal.aborted) setLocations(all);
      } catch { if (!controller.signal.aborted) setPlacesError("Locations could not be loaded."); }
    }
    load();
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const controller = new AbortController();
    if (!location) { queueMicrotask(() => setPoints([])); return () => controller.abort(); }
    async function load() {
      try {
        const all: MeetingPoint[] = [];
        let next: string | null = `meeting-points/?location=${location}&page=1`;
        while (next) {
          const result: Page<MeetingPoint> = await placesRequest<Page<MeetingPoint>>(next, { signal: controller.signal });
          all.push(...result.results);
          next = result.next ? `meeting-points/?location=${location}&page=${new URL(result.next).searchParams.get("page")}` : null;
        }
        if (!controller.signal.aborted) setPoints(all);
      } catch { if (!controller.signal.aborted) setPlacesError("Meeting points could not be loaded."); }
    }
    load();
    return () => controller.abort();
  }, [location, retry]);

  const busy = loading || searchPending;
  const count = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / 20));
  return <main className={styles.page}>
    <header className={styles.heading}><h1>Reservations</h1><p>View and search client appointments.</p></header>
    <div className={styles.filters} role="search" aria-label="Reservation filters">
      <label>Search<input type="search" placeholder="Reference, email or phone" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></label>
      <label>From date<input type="date" value={searchParams.get("date_from") ?? ""} max={searchParams.get("date_until") ?? undefined} onChange={(event) => update("date_from", event.target.value)} /></label>
      <label>Until date<input type="date" value={searchParams.get("date_until") ?? ""} min={searchParams.get("date_from") ?? undefined} onChange={(event) => update("date_until", event.target.value)} /></label>
      <label>Location<select value={location} onChange={(event) => update("location", event.target.value)}><option value="">All locations</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Meeting point<select value={searchParams.get("meeting_point") ?? ""} disabled={!location} onChange={(event) => update("meeting_point", event.target.value)}><option value="">All meeting points</option>{points.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Appointment type<select value={searchParams.get("appointment_type") ?? ""} onChange={(event) => update("appointment_type", event.target.value)}><option value="">All types</option>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Status<select value={searchParams.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Mission assignment<select value={searchParams.get("assignment") ?? ""} onChange={(event) => update("assignment", event.target.value)}><option value="">All assignments</option><option value="ASSIGNED">Assigned</option><option value="UNASSIGNED">Unassigned</option></select></label>
      <label>Booking source<select value={searchParams.get("booking_source") ?? ""} onChange={(event) => update("booking_source", event.target.value)}><option value="">All sources</option><option value="PLATFORM">Platform</option></select></label>
      <button type="button" className={styles.clear} disabled={!hasFilters} onClick={() => { setSearchInput(""); router.replace("/admin/reservations", { scroll: false }); }}>Clear filters</button>
    </div>
    {placesError && <div className={styles.error} role="alert">{placesError} <button onClick={() => { setPlacesError(""); setRetry((value) => value + 1); }}>Retry</button></div>}
    {error && <div className={styles.error} role="alert">{error.status === 401 ? <>Session expired. <Link href="/login">Sign in again</Link>.</> : error.status === 403 ? "Access denied." : error.message} <button onClick={() => setRetry((value) => value + 1)}>Retry</button></div>}
    <div className={styles.tableWrap}><table><thead><tr><th>Reference</th><th>Client</th><th>Type</th><th>Location / meeting point</th><th>Date</th><th>Time slot</th><th>Status</th><th>Mission</th><th>Created</th><th>Action</th></tr></thead><tbody>{!busy && !error && data?.results.map((item) => <tr key={item.id}><td className={styles.reference}>{item.reference}</td><td>{item.client_name || "—"}</td><td>{typeLabels[item.appointment_type]}</td><td>{item.location_name}<br /><span className={styles.muted}>{item.meeting_point_name}</span></td><td>{dateLabel(item.appointment_date)}</td><td>{slotLabel(item.timeslot_start, item.timeslot_end)}</td><td><span className={`${styles.badge} ${styles[item.status.toLowerCase()]}`}>{statusLabels[item.status]}</span></td><td><span className={`${styles.badge} ${item.assignment === "ASSIGNED" ? styles.assigned : styles.unassigned}`}>{item.assignment === "ASSIGNED" ? "Assigned" : "Unassigned"}</span></td><td>{timestampLabel(item.created_at)}</td><td><Link className={styles.action} href={`/admin/reservations/${item.id}?${queryString}`} aria-label={`View reservation ${item.reference}`}>View details</Link></td></tr>)}</tbody></table>
      {busy && <div className={styles.state} role="status">Loading reservations…</div>}
      {!busy && !error && !data?.results.length && <div className={styles.state}>{hasFilters ? "No reservations match your filters." : "No reservations yet."}</div>}
    </div>
    {!error && <div className={styles.pagination}><span>{count} reservation{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || busy} onClick={() => update("page", String(page - 1))}>Previous</button><button disabled={page >= totalPages || busy} onClick={() => update("page", String(page + 1))}>Next</button></div></div>}
  </main>;
}
