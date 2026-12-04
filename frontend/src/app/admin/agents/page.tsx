"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Agent, type AgentFields, type AgentPage, agentsRequest } from "./agents-api";
import { type Location, type Page, PlacesError, placesRequest } from "../places/locations/places-api";
import styles from "../places/locations/page.module.css";
import local from "./page.module.css";

type Form = { first_name: string; last_name: string; email: string; phone: string; location_ids: number[] };
const blank: Form = { first_name: "", last_name: "", email: "", phone: "", location_ids: [] };
const fromAgent = (agent: Agent): Form => ({ first_name: agent.first_name, last_name: agent.last_name, email: agent.email, phone: agent.phone, location_ids: agent.locations.map((location) => location.id) });
const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id));
const message = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
function errorsFor(form: Form, password: string, creating: boolean): AgentFields {
  const errors: AgentFields = {};
  for (const field of ["first_name", "last_name"] as const) if (!form[field].trim()) errors[field] = ["Required."];
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = ["Enter a valid email address."];
  if (!form.phone.trim()) errors.phone = ["Required."];
  if (creating && !password) errors.password = ["Required."];
  return errors;
}
function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button>;
}
function Field({ label, value, onChange, error, type = "text", required = true, trailing }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; type?: string; required?: boolean; trailing?: React.ReactNode }) {
  return <label className={styles.field}><span>{label}{required ? " *" : ""}</span><span className={local.inputRow}><input type={type} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} required={required} autoComplete="off" />{trailing}</span>{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}

export default function AdminAgentsPage() {
  const [rows, setRows] = useState<Agent[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState("all");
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
  const [original, setOriginal] = useState<Agent | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formErrors, setFormErrors] = useState<AgentFields>({});
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<number[]>([]);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const selectionVersion = useRef(0);
  const selectedRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const passwordPendingRef = useRef(false);
  const switchingRef = useRef(new Set<number>());
  const activeOverrides = useRef(new Map<number, boolean>());
  useEffect(() => { savingRef.current = saving || passwordPending; }, [saving, passwordPending]);
  const profileDirty = mode === "create" ? Object.entries(form).some(([key, value]) => key === "location_ids" ? (value as number[]).length > 0 : !!value) : !!original && (form.first_name !== original.first_name || form.last_name !== original.last_name || form.email !== original.email || form.phone !== original.phone || !sameIds(form.location_ids, original.locations.map((location) => location.id)));
  const dirty = profileDirty || !!password || !!confirmation;
  const dirtyRef = useRef(dirty);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  const confirmDiscard = () => !dirtyRef.current || window.confirm("Discard unsaved changes?");
  const clearPasswords = () => { setPassword(""); setConfirmation(""); setPasswordError(""); setShowPassword(false); setShowConfirmation(false); };

  useEffect(() => { const timer = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("search", query);
    if (statusFilter !== "all") params.set("is_active", statusFilter);
    if (locationFilter) params.set("location_id", locationFilter);
    if (assignmentFilter !== "all") params.set("assigned", assignmentFilter);
    queueMicrotask(() => { if (!controller.signal.aborted) { setListLoading(true); setListError(""); } });
    agentsRequest<AgentPage>(`agents/?${params}`, { signal: controller.signal }).then((data) => {
      setRows(data.results.map((agent) => ({ ...agent, is_active: activeOverrides.current.get(agent.id) ?? agent.is_active })));
      setCount(data.count); setListLoading(false);
    }).catch((error) => { if (controller.signal.aborted) return; setRows([]); setCount(0); setListError(message(error)); setListLoading(false); });
    return () => controller.abort();
  }, [page, query, statusFilter, locationFilter, assignmentFilter, refresh]);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const all: Location[] = [];
      let next: string | null = "locations/";
      while (next) {
        const data: Page<Location> = await placesRequest<Page<Location>>(next, { signal: controller.signal });
        all.push(...data.results);
        if (!data.next) break;
        const number = new URL(data.next).searchParams.get("page");
        if (!number || !/^\d+$/.test(number)) throw new PlacesError("Could not load all locations.");
        next = `locations/?page=${number}`;
      }
      if (!controller.signal.aborted) { setLocations(all); setLocationsError(""); setLocationsLoading(false); }
    };
    queueMicrotask(() => { if (!controller.signal.aborted) setLocationsLoading(true); });
    load().catch((error) => { if (!controller.signal.aborted) { setLocationsError(message(error)); setLocationsLoading(false); } });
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
    selectedRef.current = id; dirtyRef.current = false;
    setMode("details"); setSelected(id); setOriginal(null); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(true); setLocationSearch(""); clearPasswords();
    try {
      const agent = await agentsRequest<Agent>(`agents/${id}/`);
      if (version !== selectionVersion.current) return;
      const active = activeOverrides.current.get(id) ?? agent.is_active;
      setOriginal({ ...agent, is_active: active }); setForm(fromAgent(agent));
    } catch (error) { if (version === selectionVersion.current) setPanelError(message(error)); }
    finally { if (version === selectionVersion.current) setPanelLoading(false); }
  }, []);
  const openCreate = () => {
    if (savingRef.current || !confirmDiscard()) return;
    ++selectionVersion.current; selectedRef.current = null; dirtyRef.current = false;
    setMode("create"); setSelected(null); setOriginal(null); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(false); setLocationSearch(""); clearPasswords();
  };
  const close = () => {
    if (savingRef.current || !confirmDiscard()) return;
    ++selectionVersion.current; selectedRef.current = null; dirtyRef.current = false;
    setMode("closed"); setSelected(null); setOriginal(null); setForm(blank); clearPasswords();
  };
  const updateForm = (key: keyof Form, value: string | number[]) => { setForm((current) => ({ ...current, [key]: value })); setFormErrors((current) => ({ ...current, [key]: [] })); setPanelError(""); setFeedback(""); };
  const toggle = async (agent: Agent) => {
    if (switchingRef.current.has(agent.id)) return;
    switchingRef.current.add(agent.id); setSwitching((current) => [...current, agent.id]); setListError("");
    try {
      const updated = await agentsRequest<Agent>(`agents/${agent.id}/activation/`, { method: "PATCH", body: { is_active: !agent.is_active } });
      activeOverrides.current.set(agent.id, updated.is_active);
      setRows((current) => current.map((row) => row.id === agent.id ? { ...row, is_active: updated.is_active } : row));
      if (selectedRef.current === agent.id) setOriginal((current) => current?.id === agent.id ? { ...current, is_active: updated.is_active } : current);
      setRefresh((current) => current + 1);
    } catch (error) { const text = `Activation could not be changed: ${message(error)}`; setListError(text); if (selectedRef.current === agent.id) setPanelError(text); }
    finally { switchingRef.current.delete(agent.id); setSwitching((current) => current.filter((id) => id !== agent.id)); }
  };
  const save = async () => {
    if (savingRef.current || panelLoading || (mode === "details" && !profileDirty)) return;
    const errors = errorsFor(form, password, mode === "create");
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    const assignmentsChanged = mode === "create" ? form.location_ids.length > 0 : !!original && !sameIds(form.location_ids, original.locations.map((location) => location.id));
    if (assignmentsChanged && (locationsError || locationsLoading)) { setPanelError("Locations must load before changing assignments."); return; }
    if (assignmentsChanged && form.location_ids.some((id) => !locations.some((location) => location.id === id && (location.is_active || original?.locations.some((old) => old.id === id))))) { setFormErrors({ location_ids: ["Only active locations can be added."] }); return; }
    savingRef.current = true; setSaving(true); setPanelError(""); setFeedback(""); setFormErrors({});
    try {
      const identity = { first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email.trim(), phone: form.phone.trim() };
      if (mode === "create") {
        const created = await agentsRequest<Agent>("agents/", { method: "POST", body: { ...identity, password, location_ids: form.location_ids } });
        clearPasswords(); dirtyRef.current = false; setRefresh((current) => current + 1);
        await openDetails(created.id, true); setFeedback("Agent created. Give the credentials directly to the agent.");
        setNotice("Agent created. Current filters and page were kept; the new agent may not appear in this table view.");
      } else if (original) {
        const body: Record<string, unknown> = {};
        for (const key of ["first_name", "last_name", "email", "phone"] as const) if (identity[key] !== original[key]) body[key] = identity[key];
        if (!sameIds(form.location_ids, original.locations.map((location) => location.id))) body.location_ids = form.location_ids;
        if (!Object.keys(body).length) return;
        const updated = await agentsRequest<Agent>(`agents/${original.id}/`, { method: "PATCH", body });
        const active = activeOverrides.current.get(updated.id) ?? updated.is_active;
        setOriginal({ ...updated, is_active: active }); setForm(fromAgent(updated)); dirtyRef.current = !!password || !!confirmation;
        setRows((current) => current.map((row) => row.id === updated.id ? { ...updated, is_active: active } : row));
        setRefresh((current) => current + 1); setFeedback("Changes saved.");
      }
    } catch (error) { if (error instanceof PlacesError) setFormErrors(error.fields); setPanelError(message(error)); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const setNewPassword = async () => {
    if (!original || passwordPendingRef.current || savingRef.current || !password) return;
    if (password !== confirmation) { setPasswordError("Passwords do not match."); return; }
    passwordPendingRef.current = true; setPasswordPending(true); setPasswordError(""); setFeedback("");
    try {
      await agentsRequest(`agents/${original.id}/password/`, { method: "POST", body: { password } });
      clearPasswords(); setFeedback("Password updated. The agent has been signed out.");
    } catch (error) { setPasswordError(error instanceof PlacesError ? [error.fields.password?.join(" "), error.message].filter(Boolean).join(" ") : message(error)); }
    finally { passwordPendingRef.current = false; setPasswordPending(false); }
  };
  const assignmentsChanged = mode === "create" ? form.location_ids.length > 0 : !!original && !sameIds(form.location_ids, original.locations.map((location) => location.id));
  const valid = Object.keys(errorsFor(form, password, mode === "create")).length === 0 && (!assignmentsChanged || (!locationsError && !locationsLoading));
  const totalPages = Math.max(1, Math.ceil(count / 20));
  const locationOptions = [...locations];
  for (const location of original?.locations ?? []) if (!locationOptions.some((option) => option.id === location.id)) locationOptions.push({ id: location.id, name: location.name, is_active: location.is_active, address: "", description: "" });
  const matchingLocations = locationOptions.filter((location) => location.name.toLowerCase().includes(locationSearch.trim().toLowerCase()) && (location.is_active || form.location_ids.includes(location.id)));
  return <main className={styles.page}>
    <div className={styles.heading}><div><h1>Agents</h1><p>Manage agent accounts and location assignments.</p></div><button className={styles.primary} onClick={openCreate}>Add Agent</button></div>
    <div className={styles.toolbar}><label>Search<input type="search" placeholder="Name, email or phone" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label>Status<select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label><label>Location<select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setPage(1); }} disabled={locationsLoading}><option value="">All locations</option>{locationOptions.map((location) => <option key={location.id} value={location.id}>{location.name}{location.is_active ? "" : " (inactive)"}</option>)}</select></label><label>Assignment<select value={assignmentFilter} onChange={(event) => { setAssignmentFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Assigned</option><option value="false">Unassigned</option></select></label></div>
    {locationsError && <div className={styles.error} role="alert">Locations could not be loaded: {locationsError} <button onClick={() => setLocationsRefresh((current) => current + 1)}>Retry</button></div>}
    {listError && <div className={styles.error} role="alert">{listError} <button onClick={() => setRefresh((current) => current + 1)}>Retry</button></div>}
    {notice && <div className={styles.success} role="status">{notice}</div>}
    <div className={styles.tableWrap}><table><thead><tr><th>Full name</th><th>Email</th><th>Phone</th><th>Assigned locations</th><th>Active</th></tr></thead><tbody>{!listLoading && rows.map((agent) => <tr key={agent.id} className={styles.row} tabIndex={0} aria-label={`Open ${agent.first_name} ${agent.last_name}`} onClick={() => openDetails(agent.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openDetails(agent.id); } }}><td>{agent.first_name} {agent.last_name}</td><td>{agent.email}</td><td>{agent.phone}</td><td>{agent.locations.length ? <span title={agent.locations.map((location) => location.name).join(", ")}>{agent.locations.slice(0, 2).map((location) => location.name).join(", ")}{agent.locations.length > 2 ? ` +${agent.locations.length - 2}` : ""}</span> : <span className={styles.muted}>Unassigned</span>}</td><td><Switch checked={agent.is_active} disabled={switching.includes(agent.id)} label={`${agent.is_active ? "Deactivate" : "Activate"} ${agent.first_name} ${agent.last_name}`} onChange={() => toggle(agent)} /></td></tr>)}</tbody></table>{listLoading && <div className={styles.state}>Loading agents…</div>}{!listLoading && !listError && rows.length === 0 && <div className={styles.state}>{query || statusFilter !== "all" || locationFilter || assignmentFilter !== "all" ? "No agents match your filters." : "No agents yet. Add one to get started."}</div>}</div>
    <div className={styles.pagination}><span>{count} agent{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || listLoading} onClick={() => setPage((current) => current - 1)}>Previous</button><button disabled={page >= totalPages || listLoading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    {mode !== "closed" && <div className={styles.overlay}><aside className={styles.panel} aria-label={mode === "create" ? "Add Agent" : "Agent details"}><header className={styles.panelHeader}><div><h2>{mode === "create" ? "Add Agent" : original ? `${original.first_name} ${original.last_name}` : "Agent details"}</h2><p>{mode === "create" ? "Create an agent account" : "Edit agent details"}</p></div><button className={styles.close} aria-label="Close details" disabled={saving || passwordPending} onClick={close}>×</button></header><div className={styles.panelBody}>{panelLoading ? <div className={styles.state}>Loading details…</div> : mode === "create" || original ? <><section><h3>Agent</h3><div className={styles.fields}><Field label="First name" value={form.first_name} onChange={(value) => updateForm("first_name", value)} error={formErrors.first_name} /><Field label="Last name" value={form.last_name} onChange={(value) => updateForm("last_name", value)} error={formErrors.last_name} /><Field label="Email" type="email" value={form.email} onChange={(value) => updateForm("email", value)} error={formErrors.email} /><Field label="Phone" type="tel" value={form.phone} onChange={(value) => updateForm("phone", value)} error={formErrors.phone} />{mode === "create" && <Field label="Initial password" type={showPassword ? "text" : "password"} value={password} onChange={(value) => { setPassword(value); setFormErrors((current) => ({ ...current, password: [] })); }} error={formErrors.password} trailing={<button type="button" className={local.reveal} onClick={() => setShowPassword((current) => !current)}>{showPassword ? "Hide" : "Show"}</button>} />}</div><div className={styles.status}><span>Active</span>{mode === "create" ? <strong>Active on creation</strong> : <><Switch checked={!!original?.is_active} disabled={!original || switching.includes(original.id)} label={`${original?.is_active ? "Deactivate" : "Activate"} agent`} onChange={() => { if (original) toggle(original); }} /><strong>{original?.is_active ? "Active" : "Inactive"}</strong></>}</div></section><section><h3>Assigned locations <span>Optional</span></h3><label className={styles.field}><span>Search locations</span><input type="search" value={locationSearch} onChange={(event) => setLocationSearch(event.target.value)} placeholder="Search locations" /></label><div className={local.locationList}>{matchingLocations.map((location) => <label key={location.id} className={local.locationOption}><input type="checkbox" checked={form.location_ids.includes(location.id)} onChange={(event) => updateForm("location_ids", event.target.checked ? [...form.location_ids, location.id] : form.location_ids.filter((id) => id !== location.id))} /><span>{location.name}{!location.is_active && <small>Inactive · assigned already</small>}</span></label>)}{!locationsLoading && matchingLocations.length === 0 && <span className={styles.muted}>No available locations.</span>}{locationsLoading && <span className={styles.muted}>Loading locations…</span>}</div>{formErrors.location_ids?.length ? <small className={styles.fieldError}>{formErrors.location_ids.join(" ")}</small> : null}{form.location_ids.length === 0 && <p className={styles.muted}>Unassigned</p>}</section>{mode === "details" && <section><h3>Set new password</h3><p className={styles.muted}>Changing the password signs the agent out.</p><div className={styles.fields}><Field label="New password" type={showPassword ? "text" : "password"} value={password} onChange={(value) => { setPassword(value); setPasswordError(""); }} trailing={<button type="button" className={local.reveal} onClick={() => setShowPassword((current) => !current)}>{showPassword ? "Hide" : "Show"}</button>} /><Field label="Confirm new password" type={showConfirmation ? "text" : "password"} value={confirmation} onChange={(value) => { setConfirmation(value); setPasswordError(""); }} trailing={<button type="button" className={local.reveal} onClick={() => setShowConfirmation((current) => !current)}>{showConfirmation ? "Hide" : "Show"}</button>} /></div>{passwordError && <div className={styles.error} role="alert">{passwordError}</div>}<button className={local.secondary} disabled={!password || !confirmation || passwordPending || saving} onClick={setNewPassword}>{passwordPending ? "Setting password…" : "Set password"}</button></section>}</> : <div className={styles.error} role="alert">{panelError || "Could not load agent details."} <button onClick={() => selected !== null && openDetails(selected)}>Retry</button></div>}{panelError && (mode === "create" || original) && <div className={styles.error} role="alert">{panelError}</div>}{feedback && <div className={styles.success} role="status">{feedback}</div>}</div><footer className={styles.panelFooter}><button className={styles.primary} disabled={!valid || saving || passwordPending || panelLoading || (mode === "details" && !profileDirty)} onClick={save}>{saving ? "Saving…" : mode === "create" ? "Create agent" : "Save changes"}</button></footer></aside></div>}
  </main>;
}
