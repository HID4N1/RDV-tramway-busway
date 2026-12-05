"use client";

import { useEffect, useRef, useState } from "react";
import { allDateChanges, allLocations, allPoints, errorMessage, request, SchedulingError, type Availability, type BookingSettings, type DateChange, type Fields, type Location, type MeetingPoint, type Page, type Schedule } from "./scheduling-api";
import styles from "./page.module.css";

type Routine = { location: string; meeting_point: string; weekdays: number[]; start_time: string; end_time: string; capacity: string; valid_from: string; valid_until: string };
type DateDraft = { date: string; is_closed: boolean; start_time_override: string; end_time_override: string; capacity_override: string; reason: string };
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const emptyRoutine: Routine = { location: "", meeting_point: "", weekdays: [], start_time: "", end_time: "", capacity: "", valid_from: "", valid_until: "" };
const emptyDate: DateDraft = { date: "", is_closed: false, start_time_override: "", end_time_override: "", capacity_override: "", reason: "" };
const time = (value: string | null) => value?.slice(0, 5) ?? "";
const routineOf = (schedule: Schedule, points: MeetingPoint[]): Routine => ({ location: String(points.find((point) => point.id === schedule.meeting_point)?.location ?? ""), meeting_point: String(schedule.meeting_point), weekdays: [...schedule.weekdays].sort(), start_time: time(schedule.start_time), end_time: time(schedule.end_time), capacity: String(schedule.capacity), valid_from: schedule.valid_from, valid_until: schedule.valid_until ?? "" });
const dateOf = (change: DateChange): DateDraft => ({ date: change.date, is_closed: change.is_closed, start_time_override: time(change.start_time_override), end_time_override: time(change.end_time_override), capacity_override: change.capacity_override === null ? "" : String(change.capacity_override), reason: change.reason });
const changed = (a: object, b: object) => JSON.stringify(a) !== JSON.stringify(b);
const positive = (value: string) => /^\d+$/.test(value) && Number(value) > 0 && Number.isSafeInteger(Number(value));
const dateWeekday = (value: string) => { const [year, month, day] = value.split("-").map(Number); return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7; };
const weekdaysLabel = (selected: number[]) => { const sorted = [...selected].sort(); return sorted.length === 7 ? "Every day" : sorted.length === 6 && sorted.every((day, i) => day === i) ? "Monday–Saturday" : sorted.map((day) => days[day]).join(", "); };
const fieldsOf = (error: unknown) => error instanceof SchedulingError ? error.fields : {};

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button>;
}
function Field({ label, value, onChange, error, type = "text", required, min, max }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; type?: string; required?: boolean; min?: string | number; max?: string | number }) {
  return <label className={styles.field}><span>{label}{required ? " *" : ""}</span><input type={type} min={min} max={max} step={type === "number" ? 1 : undefined} value={value} required={required} aria-invalid={!!error?.length} onChange={(event) => onChange(event.target.value)} />{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}
function Select({ label, value, onChange, options, error, disabled }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; error?: string[]; disabled?: boolean }) {
  return <label className={styles.field}><span>{label} *</span><select value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error?.length} disabled={disabled}><option value="">Select {label.toLowerCase()}</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}

export default function SchedulingPage() {
  const [tab, setTab] = useState<"schedules" | "settings">("schedules");
  const [locations, setLocations] = useState<Location[]>([]);
  const [points, setPoints] = useState<MeetingPoint[]>([]);
  const [selectorsError, setSelectorsError] = useState("");
  const [selectorsLoading, setSelectorsLoading] = useState(true);
  const [selectorsRefresh, setSelectorsRefresh] = useState(0);
  const [rows, setRows] = useState<Schedule[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [filterLocation, setFilterLocation] = useState("");
  const [filterPoint, setFilterPoint] = useState("");
  const [filterActive, setFilterActive] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [mode, setMode] = useState<"closed" | "create" | "edit">("closed");
  const [selected, setSelected] = useState<Schedule | null>(null);
  const [requestedId, setRequestedId] = useState<number | null>(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [panelTab, setPanelTab] = useState<"routine" | "dates">("routine");
  const [routine, setRoutine] = useState<Routine>(emptyRoutine);
  const [routineErrors, setRoutineErrors] = useState<Fields>({});
  const [routineMessage, setRoutineMessage] = useState("");
  const [routineFailure, setRoutineFailure] = useState(false);
  const [dateChanges, setDateChanges] = useState<DateChange[]>([]);
  const [datesLoading, setDatesLoading] = useState(false);
  const [datesError, setDatesError] = useState("");
  const [editingDate, setEditingDate] = useState<DateChange | null>(null);
  const [dateFormOpen, setDateFormOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState<DateDraft>(emptyDate);
  const [dateErrors, setDateErrors] = useState<Fields>({});
  const [dateMessage, setDateMessage] = useState("");
  const [dateFailure, setDateFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<number[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<Availability[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewRefresh, setPreviewRefresh] = useState(0);
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState({ booking_horizon_days: "", next_day_cutoff_time: "" });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsFields, setSettingsFields] = useState<Fields>({});
  const [settingsMessage, setSettingsMessage] = useState("");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsRefresh, setSettingsRefresh] = useState(0);
  const selectionVersion = useRef(0);
  const panelRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const settingsBusyRef = useRef(false);
  const dirtyRef = useRef(false);
  const routineDirty = mode === "create" ? changed(routine, emptyRoutine) : !!selected && changed(routine, routineOf(selected, points));
  const dateDirty = dateFormOpen && changed(dateDraft, editingDate ? dateOf(editingDate) : emptyDate);
  const settingsDirty = !!settings && changed(settingsDraft, { booking_horizon_days: String(settings.booking_horizon_days), next_day_cutoff_time: time(settings.next_day_cutoff_time) });
  useEffect(() => { dirtyRef.current = tab === "settings" ? settingsDirty : mode !== "closed" && (routineDirty || dateDirty); }, [tab, settingsDirty, mode, routineDirty, dateDirty]);
  const routineValid = !!routine.location && !!routine.meeting_point && routine.weekdays.length > 0 && !!routine.start_time && !!routine.end_time && routine.start_time < routine.end_time && positive(routine.capacity) && !!routine.valid_from && (!routine.valid_until || routine.valid_until >= routine.valid_from);
  const dateValid = !!selected && !!dateDraft.date && dateDraft.date >= selected.valid_from && (!selected.valid_until || dateDraft.date <= selected.valid_until) && (dateDraft.is_closed || ((!dateDraft.start_time_override || /^\d\d:\d\d$/.test(dateDraft.start_time_override)) && (!dateDraft.end_time_override || /^\d\d:\d\d$/.test(dateDraft.end_time_override)) && (dateDraft.start_time_override || time(selected.start_time)) < (dateDraft.end_time_override || time(selected.end_time)) && (!dateDraft.capacity_override || positive(dateDraft.capacity_override))));
  const settingsValid = positive(settingsDraft.booking_horizon_days) && !!settingsDraft.next_day_cutoff_time;
  const confirmDiscard = () => !dirtyRef.current || window.confirm("Discard unsaved changes?");

  useEffect(() => {
    let live = true;
    queueMicrotask(() => { if (live) { setSelectorsLoading(true); setSelectorsError(""); } });
    Promise.all([allLocations(), allPoints()]).then(([loadedLocations, loadedPoints]) => { if (live) { setLocations(loadedLocations); setPoints(loadedPoints); setSelectorsLoading(false); } }).catch((error) => { if (live) { setSelectorsError(errorMessage(error)); setSelectorsLoading(false); } });
    return () => { live = false; };
  }, [selectorsRefresh]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (filterLocation) params.set("location", filterLocation);
    if (filterPoint) params.set("meeting_point", filterPoint);
    if (filterActive !== "all") params.set("is_active", filterActive);
    queueMicrotask(() => { if (!controller.signal.aborted) { setListLoading(true); setListError(""); setRows([]); setCount(0); } });
    request<Page<Schedule>>(`schedules/?${params}`, { signal: controller.signal }).then((data) => { setRows(data.results); setCount(data.count); setListLoading(false); }).catch((error) => { if (!(error instanceof DOMException && error.name === "AbortError")) { setListError(errorMessage(error)); setListLoading(false); } });
    return () => controller.abort();
  }, [page, filterLocation, filterPoint, filterActive, refresh]);
  useEffect(() => {
    if (tab !== "settings") return;
    let live = true;
    queueMicrotask(() => { if (live) { setSettingsLoading(true); setSettingsError(""); } });
    request<BookingSettings>("booking-settings/").then((data) => { if (live) { setSettings(data); setSettingsDraft({ booking_horizon_days: String(data.booking_horizon_days), next_day_cutoff_time: time(data.next_day_cutoff_time) }); setSettingsLoading(false); } }).catch((error) => { if (live) { setSettingsError(errorMessage(error)); setSettingsLoading(false); } });
    return () => { live = false; };
  }, [tab, settingsRefresh]);
  useEffect(() => {
    if (!selected || !previewOpen) return;
    const id = selected.id;
    let live = true;
    queueMicrotask(() => { if (live) { setPreviewLoading(true); setPreviewError(""); } });
    request<Availability[]>(`availability/?meeting_point=${selected.meeting_point}`).then((data) => { if (live) { setPreview(data.filter((entry) => entry.schedule === id)); setPreviewLoading(false); } }).catch((error) => { if (live) { setPreviewError(errorMessage(error)); setPreviewLoading(false); } });
    return () => { live = false; };
  }, [selected, previewOpen, previewRefresh]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    const linkClick = (event: MouseEvent) => { if (!dirtyRef.current || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; const target = event.target; if (!(target instanceof Element)) return; const link = target.closest("a[href]") as HTMLAnchorElement | null; if (link && link.origin === location.origin && link.pathname !== location.pathname && !confirmDiscard()) { event.preventDefault(); event.stopPropagation(); } };
    window.addEventListener("beforeunload", beforeUnload); document.addEventListener("click", linkClick, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", linkClick, true); };
  }, []);
  useEffect(() => { if (mode !== "closed") panelRef.current?.focus(); }, [mode]);

  const loadDates = async (id: number, version: number) => {
    setDatesLoading(true); setDatesError("");
    try { const data = await allDateChanges(id); if (version === selectionVersion.current) setDateChanges(data); }
    catch (error) { if (version === selectionVersion.current) setDatesError(errorMessage(error)); }
    finally { if (version === selectionVersion.current) setDatesLoading(false); }
  };
  const openSchedule = async (id: number, force = false) => {
    if (busyRef.current || (!force && !confirmDiscard())) return;
    if (mode === "closed") openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const version = ++selectionVersion.current;
    setMode("edit"); setRequestedId(id); setSelected(null); setPanelLoading(true); setPanelError(""); setPanelTab("routine"); setRoutineErrors({}); setRoutineMessage(""); setDateChanges([]); setDateFormOpen(false); setDateDraft(emptyDate); setDateMessage(""); setPreviewOpen(false);
    try {
      const [data, loadedPoints] = await Promise.all([request<Schedule>(`schedules/${id}/`), points.length ? Promise.resolve(points) : allPoints()]);
      if (version !== selectionVersion.current) return;
      if (!points.length) setPoints(loadedPoints);
      setSelected(data); setRoutine(routineOf(data, loadedPoints)); setPanelLoading(false);
      void loadDates(id, version);
    } catch (error) { if (version === selectionVersion.current) { setPanelError(errorMessage(error)); setPanelLoading(false); } }
  };
  const openCreate = () => { if (busyRef.current || !confirmDiscard()) return; openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; ++selectionVersion.current; setMode("create"); setRequestedId(null); setSelected(null); setRoutine(emptyRoutine); setRoutineErrors({}); setRoutineMessage(""); setPanelError(""); setPanelLoading(false); setPanelTab("routine"); setDateFormOpen(false); setPreviewOpen(false); };
  const close = () => { if (busyRef.current || !confirmDiscard()) return; ++selectionVersion.current; setMode("closed"); setSelected(null); requestAnimationFrame(() => openerRef.current?.focus()); };
  const changeTab = (next: "schedules" | "settings") => { if (next === tab || busyRef.current || settingsBusyRef.current || !confirmDiscard()) return; ++selectionVersion.current; setMode("closed"); setSelected(null); if (next === "settings") setSettingsLoading(true); setTab(next); };
  const changePanelTab = (next: "routine" | "dates") => { if (next === panelTab) return; if ((panelTab === "routine" && routineDirty || panelTab === "dates" && dateDirty) && !window.confirm("Discard unsaved changes in this section?")) return; if (panelTab === "routine" && selected) setRoutine(routineOf(selected, points)); if (panelTab === "dates") { setDateFormOpen(false); setDateDraft(emptyDate); setEditingDate(null); } setPanelTab(next); };
  const updateRoutine = (key: keyof Routine, value: string | number[]) => { setRoutine((current) => ({ ...current, [key]: value, ...(key === "location" ? { meeting_point: "" } : {}) })); setRoutineErrors((current) => ({ ...current, [key]: [] })); setRoutineMessage(""); };
  const toggleActive = async (schedule: Schedule) => {
    if (switching.includes(schedule.id)) return;
    setSwitching((current) => [...current, schedule.id]); setListError("");
    try { const updated = await request<Schedule>(`schedules/${schedule.id}/activation/`, { method: "PATCH", body: { is_active: !schedule.is_active } }); setRows((current) => current.map((item) => item.id === updated.id ? updated : item)); if (selected?.id === updated.id) setSelected(updated); setRefresh((value) => value + 1); setPreviewRefresh((value) => value + 1); }
    catch (error) { setListError(`Activation could not be changed: ${errorMessage(error)}`); }
    finally { setSwitching((current) => current.filter((id) => id !== schedule.id)); }
  };
  const saveRoutine = async () => {
    if (busyRef.current || !routineValid || !routineDirty) return;
    busyRef.current = true; setSaving(true); setRoutineErrors({}); setRoutineMessage("");
    const body = { meeting_point: Number(routine.meeting_point), weekdays: [...routine.weekdays].sort(), start_time: routine.start_time, end_time: routine.end_time, capacity: Number(routine.capacity), valid_from: routine.valid_from, valid_until: routine.valid_until || null };
    try {
      const data = await request<Schedule>(mode === "create" ? "schedules/" : `schedules/${selected?.id}/`, { method: mode === "create" ? "POST" : "PATCH", body });
      setSelected(data); setRoutine(routineOf(data, points)); setMode("edit"); setRefresh((value) => value + 1); setPreviewRefresh((value) => value + 1); setRoutineFailure(false); setRoutineMessage(mode === "create" ? "Schedule created." : "Weekly routine saved.");
      if (mode === "create") void loadDates(data.id, selectionVersion.current);
    } catch (error) { setRoutineErrors(fieldsOf(error)); setRoutineFailure(true); setRoutineMessage(errorMessage(error)); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const startDate = (change: DateChange | null) => { if (dateDirty && !window.confirm("Discard unsaved date changes?")) return; setEditingDate(change); setDateDraft(change ? dateOf(change) : emptyDate); setDateErrors({}); setDateMessage(""); setDateFormOpen(true); };
  const updateDate = (key: keyof DateDraft, value: string | boolean) => { setDateDraft((current) => ({ ...current, [key]: value, ...(key === "is_closed" && value ? { start_time_override: "", end_time_override: "", capacity_override: "" } : {}) })); setDateErrors((current) => ({ ...current, [key]: [] })); setDateMessage(""); };
  const saveDate = async () => {
    if (busyRef.current || !dateValid || !dateDirty || !selected) return;
    busyRef.current = true; setSaving(true); setDateErrors({}); setDateMessage("");
    const body = { schedule: selected.id, date: dateDraft.date, is_closed: dateDraft.is_closed, start_time_override: dateDraft.is_closed ? null : dateDraft.start_time_override || null, end_time_override: dateDraft.is_closed ? null : dateDraft.end_time_override || null, capacity_override: dateDraft.is_closed || !dateDraft.capacity_override ? null : Number(dateDraft.capacity_override), reason: dateDraft.reason };
    try { await request<DateChange>(editingDate ? `schedule-exceptions/${editingDate.id}/` : "schedule-exceptions/", { method: editingDate ? "PATCH" : "POST", body }); setDateFormOpen(false); setEditingDate(null); setDateDraft(emptyDate); setDateFailure(false); setDateMessage("Date change saved."); await loadDates(selected.id, selectionVersion.current); setPreviewRefresh((value) => value + 1); }
    catch (error) { setDateErrors(fieldsOf(error)); setDateFailure(true); setDateMessage(errorMessage(error)); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const removeDate = async () => {
    if (!editingDate || !selected || busyRef.current) return;
    const extra = !selected.weekdays.includes(dateWeekday(editingDate.date));
    if (!window.confirm(extra ? "Remove this date change? This extra date will disappear." : "Remove this date change? Normal weekly hours will be restored for this date.")) return;
    busyRef.current = true; setSaving(true); setDateMessage("");
    try { await request<void>(`schedule-exceptions/${editingDate.id}/`, { method: "DELETE" }); setDateFormOpen(false); setEditingDate(null); setDateDraft(emptyDate); setDateFailure(false); setDateMessage("Date change removed."); await loadDates(selected.id, selectionVersion.current); setPreviewRefresh((value) => value + 1); }
    catch (error) { setDateErrors(fieldsOf(error)); setDateFailure(true); setDateMessage(errorMessage(error)); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const saveSettings = async () => {
    if (settingsBusyRef.current || !settingsValid || !settingsDirty) return;
    settingsBusyRef.current = true; setSettingsSaving(true); setSettingsError(""); setSettingsFields({}); setSettingsMessage("");
    try { const data = await request<BookingSettings>("booking-settings/", { method: "PATCH", body: { booking_horizon_days: Number(settingsDraft.booking_horizon_days), next_day_cutoff_time: settingsDraft.next_day_cutoff_time } }); setSettings(data); setSettingsDraft({ booking_horizon_days: String(data.booking_horizon_days), next_day_cutoff_time: time(data.next_day_cutoff_time) }); setSettingsMessage("Booking settings saved."); setPreviewRefresh((value) => value + 1); }
    catch (error) { setSettingsFields(fieldsOf(error)); setSettingsError(errorMessage(error)); }
    finally { settingsBusyRef.current = false; setSettingsSaving(false); }
  };
  const pointName = (id: number) => points.find((point) => point.id === id)?.name ?? `Meeting point #${id}`;
  const locationName = (pointId: number) => { const point = points.find((item) => item.id === pointId); return point?.location_name ?? locations.find((item) => item.id === point?.location)?.name ?? "—"; };
  const totalPages = Math.max(1, Math.ceil(count / 20));
  const availablePoints = points.filter((point) => String(point.location) === routine.location && (mode === "edit" && point.id === selected?.meeting_point || point.is_active && locations.find((item) => item.id === point.location)?.is_active));
  const availableLocations = locations.filter((location) => location.is_active || mode === "edit" && String(location.id) === routine.location);
  const filterPoints = points.filter((point) => !filterLocation || String(point.location) === filterLocation);
  const dateExtra = selected && dateDraft.date ? !selected.weekdays.includes(dateWeekday(dateDraft.date)) : false;
  return <main className={styles.page}>
    <div className={styles.heading}><div><h1>Scheduling</h1><p>Manage weekly hours, specific dates and booking rules.</p></div>{tab === "schedules" && <button className={styles.primary} onClick={openCreate}>Add schedule</button>}</div>
    <div className={styles.tabs} role="tablist" aria-label="Scheduling sections"><button role="tab" aria-selected={tab === "schedules"} className={`${styles.tab} ${tab === "schedules" ? styles.tabActive : ""}`} onClick={() => changeTab("schedules")}>Schedules</button><button role="tab" aria-selected={tab === "settings"} className={`${styles.tab} ${tab === "settings" ? styles.tabActive : ""}`} onClick={() => changeTab("settings")}>Booking Settings</button></div>
    {tab === "schedules" ? <div role="tabpanel" aria-label="Schedules">
      <div className={styles.toolbar}><label>Location<select value={filterLocation} onChange={(event) => { setFilterLocation(event.target.value); setFilterPoint(""); setPage(1); }}><option value="">All locations</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Meeting point<select value={filterPoint} onChange={(event) => { setFilterPoint(event.target.value); setPage(1); }}><option value="">All meeting points</option>{filterPoints.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}</select></label><label>Status<select value={filterActive} onChange={(event) => { setFilterActive(event.target.value); setPage(1); }}><option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label></div>
      {selectorsError && <div className={styles.error} role="alert">Could not load locations and meeting points: {selectorsError} <button onClick={() => setSelectorsRefresh((value) => value + 1)}>Retry</button></div>}
      {listError && <div className={styles.error} role="alert">{listError} <button onClick={() => setRefresh((value) => value + 1)}>Retry</button></div>}
      <div className={styles.tableWrap}><table><thead><tr><th>Location</th><th>Meeting point</th><th>Operating weekdays</th><th>Time window</th><th>Capacity per window</th><th>Validity dates</th><th>Active</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className={styles.row} tabIndex={0} aria-label={`Open schedule for ${pointName(row.meeting_point)}`} onClick={() => openSchedule(row.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openSchedule(row.id); } }}><td>{locationName(row.meeting_point)}</td><td>{pointName(row.meeting_point)}</td><td>{weekdaysLabel(row.weekdays)}</td><td>{time(row.start_time)}–{time(row.end_time)}</td><td>{row.capacity}</td><td>{row.valid_from}{row.valid_until ? ` – ${row.valid_until}` : " onward"}</td><td><Switch checked={row.is_active} disabled={switching.includes(row.id)} label={`${row.is_active ? "Deactivate" : "Activate"} schedule for ${pointName(row.meeting_point)}`} onChange={() => toggleActive(row)} /></td></tr>)}</tbody></table>{(listLoading || selectorsLoading) && <div className={styles.state}>Loading schedules…</div>}{!listLoading && !listError && rows.length === 0 && <div className={styles.state}>{filterLocation || filterPoint || filterActive !== "all" ? "No schedules match these filters." : "No schedules yet. Add one to get started."}</div>}</div>
      <div className={styles.pagination}><span>{count} schedule{count === 1 ? "" : "s"} · Page {page} of {totalPages}</span><div><button disabled={page <= 1 || listLoading} onClick={() => setPage((value) => value - 1)}>Previous</button><button disabled={page >= totalPages || listLoading} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
    </div> : <section className={styles.settings} role="tabpanel" aria-label="Booking Settings"><h2>Booking Settings</h2>{settingsLoading ? <p className={styles.state}>Loading booking settings…</p> : settings ? <><div className={styles.fields}><Field label="Clients can book up to (days)" type="number" min={1} required value={settingsDraft.booking_horizon_days} onChange={(value) => { setSettingsDraft((current) => ({ ...current, booking_horizon_days: value })); setSettingsFields((current) => ({ ...current, booking_horizon_days: [] })); setSettingsMessage(""); }} error={settingsFields.booking_horizon_days} /><Field label="Close tomorrow’s bookings at" type="time" required value={settingsDraft.next_day_cutoff_time} onChange={(value) => { setSettingsDraft((current) => ({ ...current, next_day_cutoff_time: value })); setSettingsFields((current) => ({ ...current, next_day_cutoff_time: [] })); setSettingsMessage(""); }} error={settingsFields.next_day_cutoff_time} /></div><p className={styles.hint}>Timezone: Morocco — Africa/Casablanca. Today and past dates cannot be booked. At or after the cutoff, tomorrow cannot be booked; later eligible dates remain available. These settings apply globally. Shortening the horizon does not cancel existing reservations.</p>{settingsError && <div className={styles.error} role="alert">{settingsError}</div>}{settingsMessage && <div className={styles.success} role="status">{settingsMessage}</div>}<button className={styles.primary} disabled={!settingsDirty || !settingsValid || settingsSaving} onClick={saveSettings}>{settingsSaving ? "Saving…" : "Save changes"}</button></> : <div className={styles.error} role="alert">{settingsError || "Could not load booking settings."} <button onClick={() => setSettingsRefresh((value) => value + 1)}>Retry</button></div>}</section>}
    {tab === "schedules" && mode !== "closed" && <div className={styles.overlay}><aside className={styles.panel} ref={panelRef} role="dialog" aria-modal="true" aria-label={mode === "create" ? "Add schedule" : "Schedule details"} tabIndex={-1} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); close(); } if (event.key === "Tab") { const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, a[href]'); if (!focusable?.length) return; const first = focusable[0], last = focusable[focusable.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } } }}><header className={styles.panelHeader}><div><h2>{mode === "create" ? "Add schedule" : pointName(selected?.meeting_point ?? Number(routine.meeting_point))}</h2><p>{mode === "create" ? "Set a weekly routine" : "Manage weekly hours and specific dates"}</p></div><button className={styles.close} aria-label="Close schedule panel" disabled={saving} onClick={close}>×</button></header><div className={styles.panelBody}>{panelLoading ? <div className={styles.state}>Loading schedule…</div> : panelError && !selected && mode === "edit" ? <div className={styles.error} role="alert">{panelError} <button onClick={() => { if (requestedId) void openSchedule(requestedId, true); }}>Retry</button></div> : <>
      {mode === "edit" && <div className={styles.panelTabs} role="tablist" aria-label="Schedule details"><button role="tab" aria-selected={panelTab === "routine"} className={`${styles.tab} ${panelTab === "routine" ? styles.tabActive : ""}`} onClick={() => changePanelTab("routine")}>Weekly routine</button><button role="tab" aria-selected={panelTab === "dates"} className={`${styles.tab} ${panelTab === "dates" ? styles.tabActive : ""}`} onClick={() => changePanelTab("dates")}>Specific dates</button></div>}
      {panelTab === "routine" ? <section className={styles.fields}><Select label="Location" value={routine.location} onChange={(value) => updateRoutine("location", value)} options={availableLocations.map((item) => ({ value: String(item.id), label: `${item.name}${item.is_active ? "" : " (inactive)"}` }))} error={routineErrors.location} disabled={selectorsLoading} /><Select label="Meeting point" value={routine.meeting_point} onChange={(value) => updateRoutine("meeting_point", value)} options={availablePoints.map((point) => ({ value: String(point.id), label: `${point.name}${point.is_active ? "" : " (inactive)"}` }))} error={routineErrors.meeting_point} disabled={!routine.location || selectorsLoading} /><div className={styles.field}><span>Operating weekdays *</span><div className={styles.days}>{days.map((day, index) => <button key={day} type="button" aria-pressed={routine.weekdays.includes(index)} className={`${styles.day} ${routine.weekdays.includes(index) ? styles.daySelected : ""}`} onClick={() => updateRoutine("weekdays", routine.weekdays.includes(index) ? routine.weekdays.filter((value) => value !== index) : [...routine.weekdays, index].sort())}>{day.slice(0, 3)}</button>)}</div>{routineErrors.weekdays && <small className={styles.fieldError}>{routineErrors.weekdays.join(" ")}</small>}</div><div className={styles.two}><Field label="Start time" type="time" required value={routine.start_time} onChange={(value) => updateRoutine("start_time", value)} error={routineErrors.start_time} /><Field label="End time" type="time" required value={routine.end_time} onChange={(value) => updateRoutine("end_time", value)} error={routineErrors.end_time} /></div><Field label="Capacity per time window" type="number" min={1} required value={routine.capacity} onChange={(value) => updateRoutine("capacity", value)} error={routineErrors.capacity} /><p className={styles.hint}>Maximum reservations for this meeting point, date and time window.</p><div className={styles.two}><Field label="Effective from" type="date" required value={routine.valid_from} onChange={(value) => updateRoutine("valid_from", value)} error={routineErrors.valid_from} /><Field label="Optional end date" type="date" min={routine.valid_from} value={routine.valid_until} onChange={(value) => updateRoutine("valid_until", value)} error={routineErrors.valid_until} /></div>{routine.weekdays.length > 0 && routine.start_time && routine.end_time && routine.capacity && <div className={styles.summary}>{weekdaysLabel(routine.weekdays)} · {routine.start_time}–{routine.end_time} · {routine.capacity} places per date</div>}{routineMessage && <div className={routineFailure ? styles.error : styles.success} role={routineFailure ? "alert" : "status"}>{routineMessage}</div>}<button className={styles.primary} disabled={!routineValid || !routineDirty || saving || selectorsLoading} onClick={saveRoutine}>{saving ? "Saving…" : mode === "create" ? "Create schedule" : "Save changes"}</button></section> : <section><div className={styles.heading}><h3>Specific dates</h3><button className={styles.secondary} onClick={() => startDate(null)}>Adjust a date</button></div>{datesLoading && <p className={styles.state}>Loading date changes…</p>}{datesError && <div className={styles.error} role="alert">{datesError} <button onClick={() => selected && loadDates(selected.id, selectionVersion.current)}>Retry</button></div>}{!datesLoading && !datesError && dateChanges.length === 0 && <p className={styles.hint}>No date changes yet.</p>}<div className={styles.list}>{dateChanges.map((change) => { const extra = selected && !selected.weekdays.includes(dateWeekday(change.date)); return <button key={change.id} className={styles.item} onClick={() => startDate(change)}><strong>{change.date} · {change.is_closed ? "Closed" : extra ? "Extra date" : "Modified"}</strong>{!change.is_closed && <span>{time(change.start_time_override) || time(selected?.start_time ?? "")}–{time(change.end_time_override) || time(selected?.end_time ?? "")} · {change.capacity_override ?? selected?.capacity} places</span>}{change.reason && <span>{change.reason}</span>}</button>; })}</div>{dateFormOpen && <div className={styles.fields} style={{ marginTop: 22 }}><h3>{editingDate ? "Edit date change" : "Adjust a date"}</h3><Field label="Date" type="date" required min={selected?.valid_from} max={selected?.valid_until ?? undefined} value={dateDraft.date} onChange={(value) => updateDate("date", value)} error={dateErrors.date} /><div className={styles.field}><span>Result *</span><div className={styles.days}><button type="button" className={`${styles.day} ${dateDraft.is_closed ? styles.daySelected : ""}`} aria-pressed={dateDraft.is_closed} onClick={() => updateDate("is_closed", true)}>Close this date</button><button type="button" className={`${styles.day} ${!dateDraft.is_closed ? styles.daySelected : ""}`} aria-pressed={!dateDraft.is_closed} onClick={() => updateDate("is_closed", false)}>Open / adjust this date</button></div>{dateErrors.is_closed && <small className={styles.fieldError}>{dateErrors.is_closed.join(" ")}</small>}</div>{!dateDraft.is_closed && <><div className={styles.two}><Field label="Start time override" type="time" value={dateDraft.start_time_override} onChange={(value) => updateDate("start_time_override", value)} error={dateErrors.start_time_override} /><Field label="End time override" type="time" value={dateDraft.end_time_override} onChange={(value) => updateDate("end_time_override", value)} error={dateErrors.end_time_override} /></div><Field label="Capacity override" type="number" min={1} value={dateDraft.capacity_override} onChange={(value) => updateDate("capacity_override", value)} error={dateErrors.capacity_override} /><p className={styles.hint}>Leave overrides blank to use the saved weekly routine. A date outside its weekdays creates an extra occurrence.</p></>}<Field label="Reason (optional)" value={dateDraft.reason} onChange={(value) => updateDate("reason", value)} error={dateErrors.reason} />{dateDraft.date && <div className={styles.summary}>{dateDraft.date} · {dateDraft.is_closed ? "Closed" : `${dateExtra ? "Extra date" : "Modified"} · ${dateDraft.start_time_override || time(selected?.start_time ?? "")}–${dateDraft.end_time_override || time(selected?.end_time ?? "")} · ${dateDraft.capacity_override || selected?.capacity} places`}</div>}<p className={styles.hint}>An inactive schedule, meeting point or location still prevents booking.</p>{dateMessage && <div className={dateFailure ? styles.error : styles.success} role={dateFailure ? "alert" : "status"}>{dateMessage}</div>}<div className={styles.panelFooter}><button className={styles.primary} disabled={!dateValid || !dateDirty || saving} onClick={saveDate}>{saving ? "Saving…" : "Save date change"}</button>{editingDate && <button className={`${styles.secondary} ${styles.danger}`} disabled={saving} onClick={removeDate}>Remove date change</button>}<button className={styles.secondary} disabled={saving} onClick={() => { if (!dateDirty || window.confirm("Discard unsaved date changes?")) { setDateFormOpen(false); setDateDraft(emptyDate); setEditingDate(null); } }}>Cancel</button></div></div>}{!dateFormOpen && dateMessage && <div className={styles.success} role="status">{dateMessage}</div>}</section>}
      {selected && <details className={styles.preview} open={previewOpen} onToggle={(event) => setPreviewOpen(event.currentTarget.open)}><summary>Upcoming bookable dates</summary>{previewLoading ? <p className={styles.hint}>Loading availability…</p> : previewError ? <div className={styles.error} role="alert">{previewError} <button onClick={() => setPreviewRefresh((value) => value + 1)}>Retry</button></div> : preview.length === 0 ? <p className={styles.hint}>No bookable dates match the current rules.</p> : <table><thead><tr><th>Date</th><th>Effective hours</th><th>Configured capacity</th></tr></thead><tbody>{preview.map((item) => <tr key={item.reference}><td>{item.date}</td><td>{time(item.start_time)}–{time(item.end_time)}</td><td>{item.capacity}</td></tr>)}</tbody></table>}</details>}
    </>}</div></aside></div>}
  </main>;
}
