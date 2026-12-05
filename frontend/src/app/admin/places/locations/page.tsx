"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Location, MeetingPoint, Page, PlacesError, Fields, placesRequest } from "./places-api";
import styles from "./page.module.css";

type LocationForm = Pick<Location, "name" | "address" | "description"> & { is_active: boolean };
type PointForm = { name: string; address: string; latitude: string; longitude: string; description: string };
type PointEdit = { original: MeetingPoint; form: PointForm; errors: Fields };
const blank: LocationForm = { name: "", address: "", description: "", is_active: true };
const locationForm = (value: Location): LocationForm => ({ name: value.name, address: value.address, description: value.description, is_active: value.is_active });
const pointForm = (value: MeetingPoint): PointForm => ({ name: value.name, address: value.address, latitude: String(value.latitude), longitude: String(value.longitude), description: value.description });
const changed = (a: object, b: object) => JSON.stringify(a) !== JSON.stringify(b);
const message = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button>;
}

function Field({ label, value, onChange, error, required, multiline, type, min, max }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; required?: boolean; multiline?: boolean; type?: string; min?: number; max?: number }) {
  return <label className={styles.field}><span>{label}{required ? " *" : ""}</span>{multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} /> : <input type={type ?? "text"} min={min} max={max} step={type === "number" ? "any" : undefined} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} required={required} />}{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}

export default function LocationsPage() {
  const [rows, setRows] = useState<Location[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [mode, setMode] = useState<"closed" | "create" | "details">("closed");
  const [selected, setSelected] = useState<number | null>(null);
  const [original, setOriginal] = useState<Location | null>(null);
  const [form, setForm] = useState<LocationForm>(blank);
  const [points, setPoints] = useState<PointEdit[]>([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [formErrors, setFormErrors] = useState<Fields>({});
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<number[]>([]);
  const [expanded, setExpanded] = useState<number[]>([]);
  const selectionVersion = useRef(0);
  const savingRef = useRef(false);
  savingRef.current = saving;

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("search", query);
    if (filter !== "all") params.set("is_active", filter);
    setListLoading(true); setListError(""); setRows([]);
    placesRequest<Page<Location>>(`locations/?${params}`, { signal: controller.signal }).then((data) => {
      setRows(data.results); setCount(data.count); setListLoading(false);
    }).catch((error) => { if (error instanceof DOMException && error.name === "AbortError") return; setListError(message(error)); setListLoading(false); });
    return () => controller.abort();
  }, [page, query, filter, refresh]);

  const dirtyLocation = mode === "create" ? changed(form, blank) : !!original && changed({ name: form.name, address: form.address, description: form.description }, { name: original.name, address: original.address, description: original.description });
  const dirtyPoints = points.filter((point) => changed(point.form, pointForm(point.original)));
  const dirty = dirtyLocation || dirtyPoints.length > 0;
  const validLocation = !!form.name.trim() && !!form.address.trim() && form.name.trim().length <= 100 && form.address.trim().length <= 255;
  const validPoint = (point: PointEdit) => {
    const latitude = Number(point.form.latitude), longitude = Number(point.form.longitude);
    return !!point.form.name.trim() && !!point.form.address.trim() && point.form.name.trim().length <= 100 && point.form.address.trim().length <= 255 && point.form.latitude.trim() !== "" && point.form.longitude.trim() !== "" && Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
  };
  const valid = validLocation && dirtyPoints.every(validPoint);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const confirmDiscard = () => !dirtyRef.current || window.confirm("Discard unsaved changes?");

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    const linkClick = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;
      if (link && link.origin === location.origin && link.pathname !== location.pathname && !confirmDiscard()) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", linkClick, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", linkClick, true); };
  }, []);

  const openDetails = useCallback(async (id: number, afterCreate = false) => {
    if (savingRef.current && !afterCreate) return;
    if (!confirmDiscard()) return;
    const version = ++selectionVersion.current;
    setMode("details"); setSelected(id); setOriginal(null); setPoints([]); setExpanded([]); setForm(blank); setFormErrors({}); setFeedback(""); setPanelError(""); setPanelLoading(true);
    try {
      const [location, firstPoints] = await Promise.all([
        placesRequest<Location>(`locations/${id}/`),
        placesRequest<Page<MeetingPoint>>(`meeting-points/?location=${id}`),
      ]);
      const linked: MeetingPoint[] = [];
      linked.push(...firstPoints.results);
      let next: string | null = firstPoints.next;
      while (next) {
        const url = new URL(next);
        const nextPage = url.searchParams.get("page");
        if (!nextPage || !/^\d+$/.test(nextPage)) throw new PlacesError("Could not load all meeting points.");
        const data: Page<MeetingPoint> = await placesRequest<Page<MeetingPoint>>(`meeting-points/?location=${id}&page=${nextPage}`);
        linked.push(...data.results);
        next = data.next;
      }
      if (version !== selectionVersion.current) return;
      setOriginal(location); setForm(locationForm(location)); setPoints(linked.map((point) => ({ original: point, form: pointForm(point), errors: {} })));
    } catch (error) { if (version === selectionVersion.current) setPanelError(message(error)); }
    finally { if (version === selectionVersion.current) setPanelLoading(false); }
  }, []);

  const openCreate = () => {
    if (saving || !confirmDiscard()) return;
    ++selectionVersion.current; setMode("create"); setSelected(null); setOriginal(null); setPoints([]); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(false);
  };
  const close = () => { if (saving || !confirmDiscard()) return; ++selectionVersion.current; setMode("closed"); setSelected(null); setOriginal(null); setPoints([]); };
  const updateForm = (key: keyof LocationForm, value: string | boolean) => { setForm((current) => ({ ...current, [key]: value })); setFormErrors((current) => ({ ...current, [key]: [] })); setFeedback(""); setPanelError(""); };
  const updatePoint = (id: number, key: keyof PointForm, value: string) => { setPoints((current) => current.map((point) => point.original.id === id ? { ...point, form: { ...point.form, [key]: value }, errors: { ...point.errors, [key]: [] } } : point)); setFeedback(""); setPanelError(""); };

  const toggle = async (location: Location) => {
    if (switching.includes(location.id)) return;
    setSwitching((current) => [...current, location.id]); setFeedback("");
    try {
      const updated = await placesRequest<Location>(`locations/${location.id}/activation/`, { method: "PATCH", body: { is_active: !location.is_active } });
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      if (selected === updated.id) { setOriginal((current) => current ? { ...current, is_active: updated.is_active } : current); setForm((current) => ({ ...current, is_active: updated.is_active })); }
      if (filter !== "all") setPage(1);
      setRefresh((current) => current + 1);
    } catch (error) { const text = `Activation could not be changed: ${message(error)}`; setListError(text); if (selected === location.id) setPanelError(text); }
    finally { setSwitching((current) => current.filter((id) => id !== location.id)); }
  };

  const save = async () => {
    if (saving || !valid || !dirty) return;
    setSaving(true); setFeedback(""); setPanelError(""); setFormErrors({});
    if (mode === "create") {
      try {
        const created = await placesRequest<Location>("locations/", { method: "POST", body: { name: form.name.trim(), address: form.address.trim(), description: form.description, is_active: form.is_active } });
        setRefresh((current) => current + 1);
        setForm(blank); dirtyRef.current = false;
        await openDetails(created.id, true);
        setFeedback("Location created.");
      } catch (error) { if (error instanceof PlacesError) setFormErrors(error.fields); setPanelError(message(error)); }
      finally { setSaving(false); }
      return;
    }
    let saved = 0, failed = 0;
    if (dirtyLocation && original) {
      try {
        const updated = await placesRequest<Location>(`locations/${original.id}/`, { method: "PATCH", body: { name: form.name.trim(), address: form.address.trim(), description: form.description } });
        setOriginal(updated); setForm((current) => ({ ...current, name: updated.name, address: updated.address, description: updated.description }));
        setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
        setRefresh((current) => current + 1); saved++;
      } catch (error) { failed++; if (error instanceof PlacesError) setFormErrors(error.fields); }
    }
    for (const point of dirtyPoints) {
      try {
        const updated = await placesRequest<MeetingPoint>(`meeting-points/${point.original.id}/`, { method: "PATCH", body: { name: point.form.name.trim(), address: point.form.address.trim(), latitude: Number(point.form.latitude), longitude: Number(point.form.longitude), description: point.form.description } });
        setPoints((current) => current.map((entry) => entry.original.id === updated.id ? { original: updated, form: pointForm(updated), errors: {} } : entry)); saved++;
      } catch (error) {
        failed++; setExpanded((current) => current.includes(point.original.id) ? current : [...current, point.original.id]); setPoints((current) => current.map((entry) => entry.original.id === point.original.id ? { ...entry, errors: error instanceof PlacesError ? { ...error.fields, _error: [error.message] } : { _error: [message(error)] } } : entry));
      }
    }
    if (failed) setPanelError(saved ? `${saved} record${saved === 1 ? "" : "s"} saved; ${failed} failed. Correct the errors and retry remaining changes.` : "Changes could not be saved. Correct the errors and retry.");
    else if (saved) setFeedback(`${saved} record${saved === 1 ? "" : "s"} saved.`);
    setSaving(false);
  };

  const totalPages = Math.max(1, Math.ceil(count / 20));
  const statusLabel = useMemo(() => filter === "true" ? "active" : filter === "false" ? "inactive" : "all", [filter]);
  return <main className={styles.page}>
    <div className={styles.heading}><div><h1>Locations</h1><p>Manage locations and their meeting points.</p></div><button className={styles.primary} onClick={openCreate}>Add Location</button></div>
    <div className={styles.toolbar}><label>Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or address" type="search" /></label><label>Status<select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label></div>
    {listError && <div className={styles.error} role="alert">{listError} <button onClick={() => setRefresh((current) => current + 1)}>Retry</button></div>}
    <div className={styles.tableWrap}><table><thead><tr><th>Name</th><th>Address</th><th>Active</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className={styles.row} tabIndex={0} aria-label={`Open ${row.name}`} onClick={() => openDetails(row.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openDetails(row.id); } }}><td>{row.name}</td><td>{row.address}</td><td><Switch checked={row.is_active} disabled={switching.includes(row.id)} label={`${row.is_active ? "Deactivate" : "Activate"} ${row.name}`} onChange={() => toggle(row)} /></td></tr>)}</tbody></table>{listLoading && <div className={styles.state}>Loading locations…</div>}{!listLoading && !listError && rows.length === 0 && <div className={styles.state}>{query || filter !== "all" ? `No ${statusLabel} locations match your filters.` : "No locations yet. Add one to get started."}</div>}</div>
    <div className={styles.pagination}><span>{count} location{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || listLoading} onClick={() => setPage((current) => current - 1)}>Previous</button><button disabled={page >= totalPages || listLoading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    {mode !== "closed" && <div className={styles.overlay}><aside className={styles.panel} aria-label={mode === "create" ? "Add Location" : "Location details"}><header className={styles.panelHeader}><div><h2>{mode === "create" ? "Add Location" : original?.name ?? "Location details"}</h2><p>{mode === "create" ? "Create a new location" : "Edit location and linked meeting points"}</p></div><button className={styles.close} aria-label="Close details" disabled={saving} onClick={close}>×</button></header><div className={styles.panelBody} style={saving ? { pointerEvents: "none", opacity: 0.7 } : undefined}>{panelLoading ? <div className={styles.state}>Loading details…</div> : original || mode === "create" ? <><section><h3>Location</h3><div className={styles.fields}><Field label="Name" required value={form.name} onChange={(value) => updateForm("name", value)} error={formErrors.name} /><Field label="Address" required value={form.address} onChange={(value) => updateForm("address", value)} error={formErrors.address} /><Field label="Description" multiline value={form.description} onChange={(value) => updateForm("description", value)} error={formErrors.description} /></div><div className={styles.status}><span>Active</span>{mode === "create" ? <Switch checked={form.is_active} disabled={false} label="Initial active status" onChange={() => updateForm("is_active", !form.is_active)} /> : <><Switch checked={!!original?.is_active} disabled={!original || switching.includes(original.id) || saving} label={`${original?.is_active ? "Deactivate" : "Activate"} ${original?.name ?? "location"}`} onChange={() => { if (original) toggle(original); }} /><strong>{original?.is_active ? "Active" : "Inactive"}</strong></>}</div></section>{mode === "details" && <section><h3>Meeting points <span>{points.length}</span></h3>{points.length === 0 ? <p className={styles.muted}>No meeting points linked to this location.</p> : <div className={styles.pointList}>{points.map((point) => <div className={styles.point} key={point.original.id}><button className={styles.pointHead} aria-expanded={expanded.includes(point.original.id)} onClick={() => setExpanded((current) => current.includes(point.original.id) ? current.filter((id) => id !== point.original.id) : [...current, point.original.id])}><span><b>{point.form.name || "Unnamed meeting point"}</b><small>{point.form.address}</small></span><span>{point.original.is_active ? "Active" : "Inactive"}　{expanded.includes(point.original.id) ? "⌃" : "⌄"}</span></button>{expanded.includes(point.original.id) && <div className={styles.pointFields}>{point.errors._error && <div className={styles.error} role="alert">{point.errors._error.join(" ")}</div>}<Field label="Name" required value={point.form.name} onChange={(value) => updatePoint(point.original.id, "name", value)} error={point.errors.name} /><Field label="Address" required value={point.form.address} onChange={(value) => updatePoint(point.original.id, "address", value)} error={point.errors.address} /><div className={styles.coordinates}><Field label="Latitude" type="number" min={-90} max={90} required value={point.form.latitude} onChange={(value) => updatePoint(point.original.id, "latitude", value)} error={point.errors.latitude} /><Field label="Longitude" type="number" min={-180} max={180} required value={point.form.longitude} onChange={(value) => updatePoint(point.original.id, "longitude", value)} error={point.errors.longitude} /></div><Field label="Description" multiline value={point.form.description} onChange={(value) => updatePoint(point.original.id, "description", value)} error={point.errors.description} /></div>}</div>)}</div>}</section>}</> : <div className={styles.error} role="alert">{panelError || "Could not load location details."} <button onClick={() => selected !== null && openDetails(selected)}>Retry</button></div>}{panelError && (original || mode === "create") && <div className={styles.error} role="alert">{panelError}</div>}{feedback && <div className={styles.success} role="status">{feedback}</div>}</div><footer className={styles.panelFooter}><button className={styles.primary} disabled={!dirty || !valid || saving || panelLoading || (selected !== null && switching.includes(selected))} onClick={save}>{saving ? "Saving…" : mode === "create" ? "Create location" : "Save changes"}</button></footer></aside></div>}
  </main>;
}
