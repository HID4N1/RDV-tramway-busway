"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Fields, Location, MeetingPoint, Page, PlacesError, placesRequest } from "../locations/places-api";
import styles from "../locations/page.module.css";
import local from "./page.module.css";

type Form = { location: string; name: string; address: string; latitude: string; longitude: string; description: string; is_active: boolean };
const blank: Form = { location: "", name: "", address: "", latitude: "", longitude: "", description: "", is_active: true };
const fromPoint = (point: MeetingPoint): Form => ({ location: String(point.location), name: point.name, address: point.address, latitude: String(point.latitude), longitude: String(point.longitude), description: point.description, is_active: point.is_active });
const message = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
const changed = (a: object, b: object) => JSON.stringify(a) !== JSON.stringify(b);

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button>;
}
function Field({ label, value, onChange, error, required, multiline, type }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; required?: boolean; multiline?: boolean; type?: string }) {
  return <label className={styles.field}><span>{label}{required ? " *" : ""}</span>{multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} /> : <input type={type ?? "text"} step={type === "number" ? "any" : undefined} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} required={required} />}{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}
function validation(form: Form, creating: boolean, locations: Location[]): Fields {
  const errors: Fields = {};
  if (creating) {
    if (!form.location) errors.location = ["Select a location."];
    else if (!locations.some((location) => String(location.id) === form.location && location.is_active)) errors.location = ["Select an active location."];
  }
  if (!form.name.trim()) errors.name = ["Name is required."];
  else if (form.name.trim().length > 100) errors.name = ["Name must be 100 characters or fewer."];
  if (!form.address.trim()) errors.address = ["Address is required."];
  else if (form.address.trim().length > 255) errors.address = ["Address must be 255 characters or fewer."];
  for (const [key, min, max] of [["latitude", -90, 90], ["longitude", -180, 180]] as const) {
    const value = Number(form[key]);
    if (!form[key].trim() || !Number.isFinite(value) || value < min || value > max) errors[key] = [`${key === "latitude" ? "Latitude" : "Longitude"} must be between ${min} and ${max}.`];
  }
  return errors;
}
function nextPage(next: string): string {
  const page = new URL(next).searchParams.get("page");
  if (!page || !/^\d+$/.test(page)) throw new PlacesError("Could not load all locations.");
  return page;
}

export default function MeetingPointsPage() {
  const [rows, setRows] = useState<MeetingPoint[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  const [locationsRefresh, setLocationsRefresh] = useState(0);
  const [locationSearch, setLocationSearch] = useState("");
  const [mode, setMode] = useState<"closed" | "create" | "details">("closed");
  const [selected, setSelected] = useState<number | null>(null);
  const [original, setOriginal] = useState<MeetingPoint | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formErrors, setFormErrors] = useState<Fields>({});
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<number[]>([]);
  const selectionVersion = useRef(0);
  const selectedRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const switchPending = useRef(new Set<number>());
  const activationOverrides = useRef(new Map<number, boolean>());
  const [createBase, setCreateBase] = useState<Form>(blank);
  const dirty = mode === "create" ? changed(form, createBase) : !!original && changed({ name: form.name, address: form.address, latitude: form.latitude, longitude: form.longitude, description: form.description }, { name: original.name, address: original.address, latitude: String(original.latitude), longitude: String(original.longitude), description: original.description });
  const dirtyRef = useRef(dirty);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  const confirmDiscard = () => !dirtyRef.current || window.confirm("Discard unsaved changes?");

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("search", query);
    if (locationFilter) params.set("location", locationFilter);
    if (statusFilter !== "all") params.set("is_active", statusFilter);
    Promise.resolve().then(() => { if (!controller.signal.aborted) { setListLoading(true); setListError(""); } });
    placesRequest<Page<MeetingPoint>>(`meeting-points/?${params}`, { signal: controller.signal }).then((data) => {
      setRows(data.results); setCount(data.count); setListLoading(false);
    }).catch((error) => { if (error instanceof DOMException && error.name === "AbortError") return; setRows([]); setListError(message(error)); setListLoading(false); });
    return () => controller.abort();
  }, [page, query, locationFilter, statusFilter, refresh]);
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => { if (!controller.signal.aborted) { setLocationsLoading(true); setLocationsError(""); } });
    (async () => {
      const all: Location[] = [];
      let pageNumber = "1";
      while (true) {
        const data = await placesRequest<Page<Location>>(`locations/?page=${pageNumber}`, { signal: controller.signal });
        all.push(...data.results);
        if (!data.next) break;
        pageNumber = nextPage(data.next);
      }
      if (!controller.signal.aborted) { setLocations(all); setLocationsLoading(false); }
    })().catch((error) => { if (controller.signal.aborted) return; setLocationsError(message(error)); setLocationsLoading(false); });
    return () => controller.abort();
  }, [locationsRefresh]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    const linkClick = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;
      if (link && link.origin === location.origin && link.pathname !== location.pathname && !confirmDiscard()) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", beforeUnload); document.addEventListener("click", linkClick, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", linkClick, true); };
  }, []);

  const openDetails = useCallback(async (id: number, afterCreate = false) => {
    if (savingRef.current && !afterCreate) return;
    if (!afterCreate && !confirmDiscard()) return;
    const version = ++selectionVersion.current;
    selectedRef.current = id;
    dirtyRef.current = false;
    setMode("details"); setSelected(id); setOriginal(null); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(true);
    try {
      const point = await placesRequest<MeetingPoint>(`meeting-points/${id}/`);
      if (version !== selectionVersion.current) return;
      const active = activationOverrides.current.get(point.id) ?? point.is_active;
      setOriginal({ ...point, is_active: active }); setForm(fromPoint({ ...point, is_active: active }));
    } catch (error) { if (version === selectionVersion.current) setPanelError(message(error)); }
    finally { if (version === selectionVersion.current) setPanelLoading(false); }
  }, []);
  const openCreate = () => {
    if (saving || !confirmDiscard()) return;
    ++selectionVersion.current; dirtyRef.current = false;
    selectedRef.current = null;
    const preselected = locations.find((location) => String(location.id) === locationFilter && location.is_active);
    const initial = { ...blank, location: preselected ? String(preselected.id) : "" };
    setCreateBase(initial);
    setMode("create"); setSelected(null); setOriginal(null); setForm(initial); setFormErrors({}); setPanelError(""); setFeedback(""); setLocationSearch(""); setPanelLoading(false);
  };
  const close = () => { if (saving || !confirmDiscard()) return; ++selectionVersion.current; dirtyRef.current = false; selectedRef.current = null; setMode("closed"); setSelected(null); setOriginal(null); };
  const updateForm = (key: keyof Form, value: string | boolean) => { setForm((current) => ({ ...current, [key]: value })); setFormErrors((current) => ({ ...current, [key]: [] })); setPanelError(""); setFeedback(""); };
  const toggle = async (point: MeetingPoint) => {
    if (switchPending.current.has(point.id)) return;
    switchPending.current.add(point.id); setSwitching((current) => [...current, point.id]); setListError(""); setNotice("");
    try {
      const updated = await placesRequest<MeetingPoint>(`meeting-points/${point.id}/activation/`, { method: "PATCH", body: { is_active: !point.is_active } });
      activationOverrides.current.set(updated.id, updated.is_active);
      setRows((current) => current.map((row) => row.id === updated.id ? { ...row, is_active: updated.is_active } : row));
      if (selectedRef.current === updated.id) { setOriginal((current) => current?.id === updated.id ? { ...current, is_active: updated.is_active } : current); setForm((current) => ({ ...current, is_active: updated.is_active })); }
      setNotice(`${updated.name} is ${updated.is_active ? "active" : "inactive"}.${updated.is_active && !locations.find((location) => location.id === updated.location)?.is_active ? " Its location is inactive, so it is not bookable." : ""}`);
      setRefresh((current) => current + 1);
    } catch (error) { const text = `Activation could not be changed: ${message(error)}`; setListError(text); if (selectedRef.current === point.id) setPanelError(text); }
    finally { switchPending.current.delete(point.id); setSwitching((current) => current.filter((id) => id !== point.id)); }
  };
  const save = async () => {
    if (savingRef.current || panelLoading || (mode === "details" && !dirty)) return;
    const errors = validation(form, mode === "create", locations);
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    savingRef.current = true; setSaving(true); setPanelError(""); setFeedback(""); setFormErrors({});
    const body = { name: form.name.trim(), address: form.address.trim(), latitude: Number(form.latitude), longitude: Number(form.longitude), description: form.description };
    try {
      if (mode === "create") {
        const created = await placesRequest<MeetingPoint>("meeting-points/", { method: "POST", body: { ...body, location: Number(form.location), is_active: form.is_active } });
        dirtyRef.current = false;
        setRefresh((current) => current + 1);
        await openDetails(created.id, true);
        setFeedback("Meeting point created.");
        if ((locationFilter && locationFilter !== String(created.location)) || (statusFilter !== "all" && statusFilter !== String(created.is_active)) || (query && !`${created.name} ${created.address}`.toLowerCase().includes(query.toLowerCase()))) setNotice("Meeting point created, but the current filters may hide it from the table. Filters were kept.");
        else if (page !== 1 || count >= 20) setNotice("Meeting point created. It may be on another table page; your current page and filters were kept.");
      } else if (original) {
        const updated = await placesRequest<MeetingPoint>(`meeting-points/${original.id}/`, { method: "PATCH", body });
        setOriginal(updated); setForm(fromPoint(updated)); dirtyRef.current = false;
        setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
        setRefresh((current) => current + 1);
        setFeedback("Changes saved.");
      }
    } catch (error) { if (error instanceof PlacesError) setFormErrors(error.fields); setPanelError(message(error)); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const totalPages = Math.max(1, Math.ceil(count / 20));
  const parent = locations.find((location) => location.id === Number(mode === "create" ? form.location : original?.location));
  const locationInactive = !!parent && !parent.is_active;
  const valid = (mode !== "create" || (!locationsLoading && !locationsError)) && Object.keys(validation(form, mode === "create", locations)).length === 0;
  const matchingLocations = locations.filter((location) => location.name.toLowerCase().includes(locationSearch.trim().toLowerCase()));
  return <main className={styles.page}>
    <div className={styles.heading}><div><h1>Meeting Points</h1><p>Manage meeting points at your locations.</p></div><button className={styles.primary} onClick={openCreate}>Add Meeting Point</button></div>
    <div className={styles.toolbar}><label>Search<input type="search" placeholder="Name or address" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label>Location<select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setPage(1); }} disabled={locationsLoading}><option value="">All locations</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.is_active ? "" : " (inactive)"}</option>)}</select></label><label>Status<select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label></div>
    {locationsError && <div className={styles.error} role="alert">Locations could not be loaded: {locationsError} <button onClick={() => setLocationsRefresh((current) => current + 1)}>Retry</button></div>}
    {listError && <div className={styles.error} role="alert">{listError} <button onClick={() => setRefresh((current) => current + 1)}>Retry</button></div>}
    {notice && <div className={styles.success} role="status">{notice}</div>}
    <div className={styles.tableWrap}><table><thead><tr><th>Name</th><th>Location name</th><th>Address</th><th>Active</th></tr></thead><tbody>{!listLoading && rows.map((row) => { const rowLocation = locations.find((location) => location.id === row.location); return <tr key={row.id} className={styles.row} tabIndex={0} aria-label={`Open ${row.name}`} onClick={() => openDetails(row.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openDetails(row.id); } }}><td>{row.name}</td><td>{row.location_name || rowLocation?.name || "—"}{rowLocation && !rowLocation.is_active && <small className={local.inactive}>Location inactive</small>}</td><td>{row.address}</td><td><Switch checked={row.is_active} disabled={switching.includes(row.id)} label={`${row.is_active ? "Deactivate" : "Activate"} ${row.name}`} onChange={() => toggle(row)} /></td></tr>; })}</tbody></table>{listLoading && <div className={styles.state}>Loading meeting points…</div>}{!listLoading && !listError && rows.length === 0 && <div className={styles.state}>{query || locationFilter || statusFilter !== "all" ? "No meeting points match your filters." : "No meeting points yet. Add one to get started."}</div>}</div>
    <div className={styles.pagination}><span>{count} meeting point{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || listLoading} onClick={() => setPage((current) => current - 1)}>Previous</button><button disabled={page >= totalPages || listLoading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    {mode !== "closed" && <div className={styles.overlay}><aside className={styles.panel} aria-label={mode === "create" ? "Add Meeting Point" : "Meeting point details"}><header className={styles.panelHeader}><div><h2>{mode === "create" ? "Add Meeting Point" : original?.name ?? "Meeting point details"}</h2><p>{mode === "create" ? "Create a new meeting point" : "Edit meeting point details"}</p></div><button className={styles.close} aria-label="Close details" disabled={saving} onClick={close}>×</button></header><div className={styles.panelBody} style={saving ? { pointerEvents: "none", opacity: 0.7 } : undefined}>{panelLoading ? <div className={styles.state}>Loading details…</div> : mode === "create" || original ? <section><h3>Meeting point</h3><div className={styles.fields}>{mode === "create" ? <div className={local.locationField}><label className={styles.field}><span>Location *</span><input type="search" placeholder="Search locations" value={locationSearch} onChange={(event) => setLocationSearch(event.target.value)} /></label><label className={styles.field}><span>Select location</span><select value={form.location} onChange={(event) => updateForm("location", event.target.value)} disabled={locationsLoading || !!locationsError} aria-invalid={!!formErrors.location?.length}><option value="">Choose a location</option>{matchingLocations.map((location) => <option key={location.id} value={location.id} disabled={!location.is_active}>{location.name}{location.is_active ? "" : " (inactive)"}</option>)}{form.location && !matchingLocations.some((location) => String(location.id) === form.location) && parent && <option value={parent.id}>{parent.name}</option>}</select>{formErrors.location?.length ? <small className={styles.fieldError}>{formErrors.location.join(" ")}</small> : null}</label></div> : <div className={styles.field}><span>Location</span><div className={local.readonly}>{original?.location_name || parent?.name || "—"}</div></div>}<Field label="Name" required value={form.name} onChange={(value) => updateForm("name", value)} error={formErrors.name} /><Field label="Address" required value={form.address} onChange={(value) => updateForm("address", value)} error={formErrors.address} /><div className={styles.coordinates}><Field label="Latitude" type="number" required value={form.latitude} onChange={(value) => updateForm("latitude", value)} error={formErrors.latitude} /><Field label="Longitude" type="number" required value={form.longitude} onChange={(value) => updateForm("longitude", value)} error={formErrors.longitude} /></div><Field label="Description" multiline value={form.description} onChange={(value) => updateForm("description", value)} error={formErrors.description} /></div><div className={styles.status}><span>Active</span>{mode === "create" ? <Switch checked={form.is_active} disabled={false} label="Initial active status" onChange={() => updateForm("is_active", !form.is_active)} /> : <><Switch checked={!!original?.is_active} disabled={!original || switching.includes(original.id) || saving} label={`${original?.is_active ? "Deactivate" : "Activate"} ${original?.name ?? "meeting point"}`} onChange={() => { if (original) toggle(original); }} /><strong>{original?.is_active ? "Active" : "Inactive"}</strong></>}</div>{locationInactive && <p className={local.warning}>Location inactive. This meeting point is not bookable while its location is inactive.</p>}</section> : <div className={styles.error} role="alert">{panelError || "Could not load meeting point details."} <button onClick={() => selected !== null && openDetails(selected)}>Retry</button></div>}{panelError && (mode === "create" || original) && <div className={styles.error} role="alert">{panelError}</div>}{feedback && <div className={styles.success} role="status">{feedback}</div>}</div><footer className={styles.panelFooter}><button className={styles.primary} disabled={!valid || saving || panelLoading || (mode === "details" && (!dirty || !original || switching.includes(original.id)))} onClick={save}>{saving ? "Saving…" : mode === "create" ? "Create meeting point" : "Save changes"}</button></footer></aside></div>}
  </main>;
}
