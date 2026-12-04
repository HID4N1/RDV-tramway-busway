"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PlacesError } from "../places/locations/places-api";
import styles from "../places/locations/page.module.css";
import local from "../agents/page.module.css";
import clientStyles from "./page.module.css";
import { type Client, type ClientCategory, type ClientFields, type ClientPage, clientsRequest } from "./clients-api";

type Form = Pick<Client, "first_name" | "last_name" | "email" | "phone" | "category" | "educational_establishment" | "workplace" | "email_verified">;
const blank: Form = { first_name: "", last_name: "", email: "", phone: "", category: "student", educational_establishment: "", workplace: "", email_verified: false };
const fromClient = (client: Client): Form => ({ first_name: client.first_name, last_name: client.last_name, email: client.email, phone: client.phone, category: client.category, educational_establishment: client.educational_establishment, workplace: client.workplace, email_verified: client.email_verified });
const message = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
function validate(form: Form, creating: boolean, password: string): ClientFields {
  const errors: ClientFields = {};
  for (const key of ["first_name", "last_name", "phone"] as const) if (!form[key].trim()) errors[key] = ["Required."];
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = ["Enter a valid email address."];
  if (creating && !password) errors.password = ["Required."];
  return errors;
}
function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button>;
}
function Field({ label, value, onChange, error, type = "text", required = true, trailing }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; type?: string; required?: boolean; trailing?: React.ReactNode }) {
  return <label className={styles.field}><span>{label}{required ? " *" : ""}</span><span className={local.inputRow}><input type={type} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} required={required} autoComplete="off" />{trailing}</span>{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}
const dateText = (value: string | null) => value ? new Date(value).toLocaleString() : "Never";

export default function AdminClientsPage() {
  const [rows, setRows] = useState<Client[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"closed" | "create" | "details">("closed");
  const [selected, setSelected] = useState<number | null>(null);
  const [original, setOriginal] = useState<Client | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formErrors, setFormErrors] = useState<ClientFields>({});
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
  const busyRef = useRef(false);
  const switchingRef = useRef(new Set<number>());
  const activeOverrides = useRef(new Map<number, boolean>());
  const profileDirty = mode === "create" ? Object.entries(form).some(([key, value]) => key !== "category" && key !== "email_verified" && !!value) || form.category !== "student" || form.email_verified : !!original && (Object.keys(form) as (keyof Form)[]).some((key) => form[key] !== original[key]);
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
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (activeFilter !== "all") params.set("is_active", activeFilter);
    if (verifiedFilter !== "all") params.set("email_verified", verifiedFilter);
    queueMicrotask(() => { if (!controller.signal.aborted) { setListLoading(true); setListError(""); } });
    clientsRequest<ClientPage>(`clients/?${params}`, { signal: controller.signal }).then((data) => {
      setRows(data.results.map((client) => ({ ...client, is_active: activeOverrides.current.get(client.id) ?? client.is_active })));
      setCount(data.count); setListLoading(false);
    }).catch((error) => { if (!controller.signal.aborted) { setRows([]); setCount(0); setListError(message(error)); setListLoading(false); } });
    return () => controller.abort();
  }, [page, query, categoryFilter, activeFilter, verifiedFilter, refresh]);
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
    if (busyRef.current && !afterCreate) return;
    if (!afterCreate && !confirmDiscard()) return;
    const version = ++selectionVersion.current;
    selectedRef.current = id; dirtyRef.current = false;
    setMode("details"); setSelected(id); setOriginal(null); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(true); clearPasswords();
    try {
      const client = await clientsRequest<Client>(`clients/${id}/`);
      if (version !== selectionVersion.current) return;
      const current = { ...client, is_active: activeOverrides.current.get(id) ?? client.is_active };
      setOriginal(current); setForm(fromClient(current));
    } catch (error) { if (version === selectionVersion.current) setPanelError(message(error)); }
    finally { if (version === selectionVersion.current) setPanelLoading(false); }
  }, []);
  const openCreate = () => {
    if (busyRef.current || !confirmDiscard()) return;
    ++selectionVersion.current; selectedRef.current = null; dirtyRef.current = false;
    setMode("create"); setSelected(null); setOriginal(null); setForm(blank); setFormErrors({}); setPanelError(""); setFeedback(""); setPanelLoading(false); clearPasswords();
  };
  const close = () => {
    if (busyRef.current || !confirmDiscard()) return;
    ++selectionVersion.current; selectedRef.current = null; dirtyRef.current = false;
    setMode("closed"); setSelected(null); setOriginal(null); setForm(blank); clearPasswords();
  };
  const updateForm = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value, ...(key === "email" && original ? { email_verified: value === original.email ? original.email_verified : false } : {}) }));
    setFormErrors((current) => ({ ...current, [key]: [] })); setPanelError(""); setFeedback("");
  };
  const changeCategory = (category: ClientCategory) => {
    if (category === form.category) return;
    const discarded = category === "student" ? form.workplace : form.educational_establishment;
    if (discarded.trim() && !window.confirm(`Changing category will clear the ${category === "student" ? "place of work" : "establishment"}. Continue?`)) return;
    setForm((current) => ({ ...current, category, educational_establishment: category === "student" ? current.educational_establishment : "", workplace: category === "employee" ? current.workplace : "" }));
    setFormErrors({}); setPanelError(""); setFeedback("");
  };
  const toggle = async (client: Client) => {
    if (switchingRef.current.has(client.id)) return;
    switchingRef.current.add(client.id); setSwitching((current) => [...current, client.id]); setListError("");
    try {
      const updated = await clientsRequest<Client>(`clients/${client.id}/activation/`, { method: "PATCH", body: { is_active: !client.is_active } });
      activeOverrides.current.set(client.id, updated.is_active);
      setRows((current) => current.map((row) => row.id === client.id ? { ...row, is_active: updated.is_active } : row));
      if (selectedRef.current === client.id) setOriginal((current) => current?.id === client.id ? { ...current, is_active: updated.is_active } : current);
      setRefresh((current) => current + 1);
    } catch (error) { const detail = `Activation could not be changed: ${message(error)}`; setListError(detail); if (selectedRef.current === client.id) setPanelError(detail); }
    finally { switchingRef.current.delete(client.id); setSwitching((current) => current.filter((id) => id !== client.id)); }
  };
  const save = async () => {
    if (busyRef.current || panelLoading || (mode === "details" && !profileDirty)) return;
    const errors = validate(form, mode === "create", password);
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    busyRef.current = true; setSaving(true); setPanelError(""); setFeedback(""); setFormErrors({});
    try {
      const values = { ...form, first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email.trim(), phone: form.phone.trim(), educational_establishment: form.educational_establishment.trim(), workplace: form.workplace.trim() };
      if (mode === "create") {
        const created = await clientsRequest<Client>("clients/", { method: "POST", body: { ...values, password } });
        clearPasswords(); dirtyRef.current = false; setRefresh((current) => current + 1);
        await openDetails(created.id, true); setFeedback("Client created. Provide the password directly to the client.");
        setNotice("Client created. Current filters and page were kept; the client may not appear in this table view.");
      } else if (original) {
        const body: Partial<Form> = {};
        for (const key of Object.keys(values) as (keyof Form)[]) if (values[key] !== original[key]) Object.assign(body, { [key]: values[key] });
        if (!Object.keys(body).length) return;
        const updated = await clientsRequest<Client>(`clients/${original.id}/`, { method: "PATCH", body });
        const current = { ...updated, is_active: activeOverrides.current.get(updated.id) ?? updated.is_active };
        setOriginal(current); setForm(fromClient(current)); dirtyRef.current = !!password || !!confirmation;
        setRows((existing) => existing.map((row) => row.id === current.id ? current : row));
        setRefresh((value) => value + 1); setFeedback("Changes saved.");
      }
    } catch (error) { if (error instanceof PlacesError) setFormErrors(error.fields); setPanelError(message(error)); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const setNewPassword = async () => {
    if (!original || busyRef.current || !password || !confirmation) return;
    if (password !== confirmation) { setPasswordError("Passwords do not match."); return; }
    busyRef.current = true; setPasswordPending(true); setPasswordError(""); setFeedback("");
    try {
      await clientsRequest(`clients/${original.id}/password/`, { method: "POST", body: { password } });
      clearPasswords(); setFeedback("Password updated. Existing sessions were signed out.");
    } catch (error) { setPasswordError(error instanceof PlacesError ? error.fields.password?.join(" ") || error.message : message(error)); }
    finally { busyRef.current = false; setPasswordPending(false); }
  };
  const valid = Object.keys(validate(form, mode === "create", password)).length === 0;
  const totalPages = Math.max(1, Math.ceil(count / 20));
  return <main className={styles.page}>
    <div className={styles.heading}><div><h1>Clients</h1><p>Manage client accounts and email verification.</p></div><button className={styles.primary} onClick={openCreate}>Add Client</button></div>
    <div className={styles.toolbar}><label>Search<input type="search" placeholder="Name, email or phone" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label>Category<select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="student">Student</option><option value="employee">Employee</option></select></label><label>Activation<select value={activeFilter} onChange={(event) => { setActiveFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label><label>Verification<select value={verifiedFilter} onChange={(event) => { setVerifiedFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Verified</option><option value="false">Unverified</option></select></label></div>
    {listError && <div className={styles.error} role="alert">{listError} <button onClick={() => setRefresh((value) => value + 1)}>Retry</button></div>}
    {notice && <div className={styles.success} role="status">{notice}</div>}
    <div className={`${styles.tableWrap} ${clientStyles.clientTable}`}><table><thead><tr><th>Full name</th><th>Email</th><th>Phone</th><th>Category</th><th>Verified</th><th>Active</th></tr></thead><tbody>{!listLoading && rows.map((client) => <tr key={client.id} className={styles.row} tabIndex={0} aria-label={`Open ${client.first_name} ${client.last_name}`} onClick={() => openDetails(client.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openDetails(client.id); } }}><td>{client.first_name} {client.last_name}</td><td>{client.email}</td><td>{client.phone}</td><td>{client.category === "student" ? "Student" : "Employee"}</td><td>{client.email_verified ? "Verified" : "Unverified"}</td><td><Switch checked={client.is_active} disabled={switching.includes(client.id)} label={`${client.is_active ? "Deactivate" : "Activate"} ${client.first_name} ${client.last_name}`} onChange={() => toggle(client)} /></td></tr>)}</tbody></table>{listLoading && <div className={styles.state}>Loading clients…</div>}{!listLoading && !listError && rows.length === 0 && <div className={styles.state}>{query || categoryFilter !== "all" || activeFilter !== "all" || verifiedFilter !== "all" ? "No clients match your filters." : "No clients yet. Add one to get started."}</div>}</div>
    <div className={styles.pagination}><span>{count} client{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || listLoading} onClick={() => setPage((value) => value - 1)}>Previous</button><button disabled={page >= totalPages || listLoading} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
    {mode !== "closed" && <div className={styles.overlay}><aside className={styles.panel} aria-label={mode === "create" ? "Add Client" : "Client details"}><header className={styles.panelHeader}><div><h2>{mode === "create" ? "Add Client" : original ? `${original.first_name} ${original.last_name}` : "Client details"}</h2><p>{mode === "create" ? "Create a client account" : "Edit client details"}</p></div><button className={styles.close} aria-label="Close details" disabled={saving || passwordPending} onClick={close}>×</button></header><div className={styles.panelBody}>{panelLoading ? <div className={styles.state}>Loading details…</div> : mode === "create" || original ? <><section><h3>Client</h3><div className={styles.fields}><Field label="First name" value={form.first_name} onChange={(value) => updateForm("first_name", value)} error={formErrors.first_name} /><Field label="Last name" value={form.last_name} onChange={(value) => updateForm("last_name", value)} error={formErrors.last_name} /><Field label="Email" type="email" value={form.email} onChange={(value) => updateForm("email", value)} error={formErrors.email} /><Field label="Phone" type="tel" value={form.phone} onChange={(value) => updateForm("phone", value)} error={formErrors.phone} /><label className={styles.field}><span>Category *</span><select className={clientStyles.categorySelect} value={form.category} onChange={(event) => changeCategory(event.target.value as ClientCategory)}><option value="student">Student</option><option value="employee">Employee</option></select>{formErrors.category?.length ? <small className={styles.fieldError}>{formErrors.category.join(" ")}</small> : null}</label>{form.category === "student" ? <Field label="Establishment" value={form.educational_establishment} onChange={(value) => updateForm("educational_establishment", value)} error={formErrors.educational_establishment} required={false} /> : <Field label="Place of work" value={form.workplace} onChange={(value) => updateForm("workplace", value)} error={formErrors.workplace} required={false} />}{mode === "create" && <Field label="Initial password" type={showPassword ? "text" : "password"} value={password} onChange={(value) => { setPassword(value); setFormErrors((current) => ({ ...current, password: [] })); }} error={formErrors.password} trailing={<button type="button" className={local.reveal} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>} />}</div><label className={styles.status}><input type="checkbox" checked={form.email_verified} onChange={(event) => updateForm("email_verified", event.target.checked)} /><strong>Email verified</strong></label>{formErrors.email_verified?.length ? <small className={styles.fieldError}>{formErrors.email_verified.join(" ")}</small> : null}<p className={styles.muted}>A verified email is required to log in. Changing an email resets verification unless you explicitly mark the new address verified.</p><div className={styles.status}><span>Active</span>{mode === "create" ? <strong>Active on creation</strong> : <><Switch checked={!!original?.is_active} disabled={!original || switching.includes(original.id)} label={`${original?.is_active ? "Deactivate" : "Activate"} client`} onChange={() => { if (original) toggle(original); }} /><strong>{original?.is_active ? "Active" : "Inactive"}</strong></>}</div>{original && <p className={styles.muted}>Joined: {dateText(original.date_joined)} · Last login: {dateText(original.last_login)}</p>}</section>{mode === "details" && <section><h3>Set new password</h3><p className={styles.muted}>Changing the password signs the client out. Profile edits stay in this panel.</p><div className={styles.fields}><Field label="New password" type={showPassword ? "text" : "password"} value={password} onChange={(value) => { setPassword(value); setPasswordError(""); }} trailing={<button type="button" className={local.reveal} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>} /><Field label="Confirm new password" type={showConfirmation ? "text" : "password"} value={confirmation} onChange={(value) => { setConfirmation(value); setPasswordError(""); }} trailing={<button type="button" className={local.reveal} onClick={() => setShowConfirmation((value) => !value)}>{showConfirmation ? "Hide" : "Show"}</button>} /></div>{passwordError && <div className={styles.error} role="alert">{passwordError}</div>}<button className={local.secondary} disabled={!password || !confirmation || passwordPending || saving} onClick={setNewPassword}>{passwordPending ? "Setting password…" : "Set new password"}</button></section>}</> : <div className={styles.error} role="alert">{panelError || "Could not load client details."} <button onClick={() => selected !== null && openDetails(selected)}>Retry</button></div>}{panelError && (mode === "create" || original) && <div className={styles.error} role="alert">{panelError}</div>}{feedback && <div className={styles.success} role="status">{feedback}</div>}</div><footer className={styles.panelFooter}><button className={styles.primary} disabled={!valid || saving || passwordPending || panelLoading || (mode === "details" && !profileDirty)} onClick={save}>{saving ? "Saving…" : mode === "create" ? "Create client" : "Save changes"}</button></footer></aside></div>}
  </main>;
}
