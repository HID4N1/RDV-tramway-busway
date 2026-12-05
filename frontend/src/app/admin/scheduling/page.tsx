"use client";

import { useEffect, useState } from "react";
import { errorMessage, request, SchedulingError, type BlockedDate, type BookingSettings, type Fields, type Page, type Timeslot } from "./scheduling-api";
import styles from "./page.module.css";

const time = (value: string) => value.slice(0, 5);
const positive = (value: string) => /^\d+$/.test(value) && Number(value) > 0 && Number.isSafeInteger(Number(value));
const fieldsOf = (error: unknown): Fields => error instanceof SchedulingError ? error.fields : {};

function Field({ label, value, onChange, error, type = "text", min }: { label: string; value: string; onChange: (value: string) => void; error?: string[]; type?: string; min?: number }) {
  return <label className={styles.field}><span>{label}</span><input type={type} min={min} step={type === "number" ? 1 : undefined} value={value} aria-invalid={!!error?.length} onChange={(event) => onChange(event.target.value)} />{error?.length ? <small className={styles.fieldError}>{error.join(" ")}</small> : null}</label>;
}

export default function SchedulingPage() {
  const [slots, setSlots] = useState<Timeslot[]>([]);
  const [dates, setDates] = useState<BlockedDate[]>([]);
  const [slotPage, setSlotPage] = useState(1);
  const [datePage, setDatePage] = useState(1);
  const [slotCount, setSlotCount] = useState(0);
  const [dateCount, setDateCount] = useState(0);
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [draftSettings, setDraftSettings] = useState({ booking_horizon_days: "", next_day_cutoff_time: "", max_reservations: "" });
  const [slotDraft, setSlotDraft] = useState({ start_time: "", end_time: "" });
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [dateDraft, setDateDraft] = useState({ date: "", reason: "" });
  const [editingDate, setEditingDate] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, Fields>>({});
  const [message, setMessage] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([request<Page<Timeslot>>(`timeslots/?page=${slotPage}`), request<Page<BlockedDate>>(`blocked-dates/?page=${datePage}`), request<BookingSettings>("booking-settings/")]).then(([loadedSlots, loadedDates, loadedSettings]) => {
      if (!live) return;
      setSlots(loadedSlots.results); setDates(loadedDates.results);
      setSlotCount(loadedSlots.count); setDateCount(loadedDates.count); setSettings(loadedSettings);
      setDraftSettings({ booking_horizon_days: String(loadedSettings.booking_horizon_days), next_day_cutoff_time: time(loadedSettings.next_day_cutoff_time), max_reservations: String(loadedSettings.max_reservations) });
      setLoading(false);
    }).catch((error) => { if (live) { setMessage({ load: errorMessage(error) }); setLoading(false); } });
    return () => { live = false; };
  }, [refresh, slotPage, datePage]);

  async function run(section: string, work: () => Promise<void>) {
    if (busy) return;
    setBusy(section); setErrors((current) => ({ ...current, [section]: {} })); setMessage((current) => ({ ...current, [section]: "" }));
    try { await work(); }
    catch (error) { setErrors((current) => ({ ...current, [section]: fieldsOf(error) })); setMessage((current) => ({ ...current, [section]: errorMessage(error) })); }
    finally { setBusy(""); }
  }
  async function saveSlot() {
    if (!slotDraft.start_time || !slotDraft.end_time || slotDraft.start_time >= slotDraft.end_time) return;
    await run("slots", async () => {
      await request(editingSlot ? `timeslots/${editingSlot}/` : "timeslots/", { method: editingSlot ? "PATCH" : "POST", body: slotDraft });
      setEditingSlot(null); setSlotDraft({ start_time: "", end_time: "" }); setRefresh((value) => value + 1);
    });
  }
  async function toggleSlot(slot: Timeslot) {
    await run("slots", async () => {
      const updated = await request<Timeslot>(`timeslots/${slot.id}/`, { method: "PATCH", body: { is_active: !slot.is_active } });
      setSlots((current) => current.map((item) => item.id === updated.id ? updated : item));
    });
  }
  async function saveDate() {
    if (!dateDraft.date) return;
    await run("dates", async () => {
      await request(editingDate ? `blocked-dates/${editingDate}/` : "blocked-dates/", { method: editingDate ? "PATCH" : "POST", body: dateDraft });
      setEditingDate(null); setDateDraft({ date: "", reason: "" }); setRefresh((value) => value + 1);
    });
  }
  async function unblockDate(id: number) {
    await run("dates", async () => { await request(`blocked-dates/${id}/`, { method: "DELETE" }); if (datePage > 1 && dateCount - 1 <= (datePage - 1) * 20) setDatePage((page) => page - 1); setRefresh((value) => value + 1); if (editingDate === id) { setEditingDate(null); setDateDraft({ date: "", reason: "" }); } });
  }
  async function saveSettings() {
    if (!positive(draftSettings.booking_horizon_days) || !positive(draftSettings.max_reservations) || !draftSettings.next_day_cutoff_time) return;
    await run("settings", async () => {
      const body: Partial<BookingSettings> = {};
      if (settings && draftSettings.booking_horizon_days !== String(settings.booking_horizon_days)) body.booking_horizon_days = Number(draftSettings.booking_horizon_days);
      if (settings && draftSettings.next_day_cutoff_time !== time(settings.next_day_cutoff_time)) body.next_day_cutoff_time = draftSettings.next_day_cutoff_time;
      if (settings && draftSettings.max_reservations !== String(settings.max_reservations)) body.max_reservations = Number(draftSettings.max_reservations);
      const updated = await request<BookingSettings>("booking-settings/", { method: "PATCH", body });
      setSettings(updated); setDraftSettings({ booking_horizon_days: String(updated.booking_horizon_days), next_day_cutoff_time: time(updated.next_day_cutoff_time), max_reservations: String(updated.max_reservations) });
      setMessage((current) => ({ ...current, settings: "Settings saved." }));
    });
  }
  const changedSettings = !!settings && (draftSettings.booking_horizon_days !== String(settings.booking_horizon_days) || draftSettings.next_day_cutoff_time !== time(settings.next_day_cutoff_time) || draftSettings.max_reservations !== String(settings.max_reservations));
  const updateSettings = (key: keyof typeof draftSettings, value: string) => setDraftSettings((current) => ({ ...current, [key]: value }));
  return <main className={styles.page}>
    <header className={styles.heading}><div><h1>Scheduling configuration</h1><p>Shared availability for every active location and meeting point.</p></div></header>
    {loading ? <p className={styles.state}>Loading scheduling configuration…</p> : message.load ? <div className={styles.error} role="alert">{message.load} <button onClick={() => { setLoading(true); setRefresh((value) => value + 1); }}>Retry</button></div> : <div className={styles.sections}>
      <section className={styles.configSection}><h2>Shared timeslots</h2><p className={styles.hint}>Active timeslots repeat every day of every week at all active meeting points.</p>
        <div className={styles.tableWrap}><table><thead><tr><th>Start</th><th>End</th><th>Status</th><th>Actions</th></tr></thead><tbody>{slots.map((slot) => <tr key={slot.id}><td>{time(slot.start_time)}</td><td>{time(slot.end_time)}</td><td>{slot.is_active ? "Active" : "Inactive"}</td><td><div className={styles.actions}><button className={styles.secondary} disabled={!!busy} onClick={() => { setEditingSlot(slot.id); setSlotDraft({ start_time: time(slot.start_time), end_time: time(slot.end_time) }); }}>Edit</button><button className={styles.secondary} disabled={!!busy} onClick={() => toggleSlot(slot)}>{slot.is_active ? "Deactivate" : "Activate"}</button></div></td></tr>)}</tbody></table></div>
        {slots.length === 0 && <p className={styles.hint}>No timeslots yet.</p>}
        {slotCount > 20 && <div className={styles.actions}><button className={styles.secondary} disabled={slotPage === 1 || !!busy} onClick={() => setSlotPage((page) => page - 1)}>Previous</button><span>Page {slotPage} of {Math.ceil(slotCount / 20)}</span><button className={styles.secondary} disabled={slotPage * 20 >= slotCount || !!busy} onClick={() => setSlotPage((page) => page + 1)}>Next</button></div>}
        <div className={styles.formRow}><Field label="Start time" type="time" value={slotDraft.start_time} onChange={(value) => setSlotDraft((current) => ({ ...current, start_time: value }))} error={errors.slots?.start_time} /><Field label="End time" type="time" value={slotDraft.end_time} onChange={(value) => setSlotDraft((current) => ({ ...current, end_time: value }))} error={errors.slots?.end_time} /><button className={styles.primary} disabled={!!busy || !slotDraft.start_time || !slotDraft.end_time || slotDraft.start_time >= slotDraft.end_time} onClick={saveSlot}>{editingSlot ? "Save timeslot" : "Add timeslot"}</button>{editingSlot && <button className={styles.secondary} onClick={() => { setEditingSlot(null); setSlotDraft({ start_time: "", end_time: "" }); }}>Cancel</button>}</div>
        {slotDraft.start_time && slotDraft.end_time && slotDraft.start_time >= slotDraft.end_time && <p className={styles.inlineError}>End time must be after start time.</p>}{message.slots && <p className={styles.error} role="alert">{message.slots}</p>}
      </section>
      <section className={styles.configSection}><h2>Globally blocked dates</h2><p className={styles.hint}>A blocked date is unavailable at every location, meeting point, and timeslot.</p>
        <div className={styles.tableWrap}><table><thead><tr><th>Date</th><th>Reason</th><th>Actions</th></tr></thead><tbody>{dates.map((item) => <tr key={item.id}><td>{item.date}</td><td>{item.reason || "—"}</td><td><div className={styles.actions}><button className={styles.secondary} disabled={!!busy} onClick={() => { setEditingDate(item.id); setDateDraft({ date: item.date, reason: item.reason }); }}>Edit</button><button className={styles.secondary} disabled={!!busy} onClick={() => unblockDate(item.id)}>Unblock</button></div></td></tr>)}</tbody></table></div>
        {dates.length === 0 && <p className={styles.hint}>No dates are blocked.</p>}
        {dateCount > 20 && <div className={styles.actions}><button className={styles.secondary} disabled={datePage === 1 || !!busy} onClick={() => setDatePage((page) => page - 1)}>Previous</button><span>Page {datePage} of {Math.ceil(dateCount / 20)}</span><button className={styles.secondary} disabled={datePage * 20 >= dateCount || !!busy} onClick={() => setDatePage((page) => page + 1)}>Next</button></div>}
        <div className={styles.formRow}><Field label="Date" type="date" value={dateDraft.date} onChange={(value) => setDateDraft((current) => ({ ...current, date: value }))} error={errors.dates?.date} /><Field label="Reason (optional)" value={dateDraft.reason} onChange={(value) => setDateDraft((current) => ({ ...current, reason: value }))} error={errors.dates?.reason} /><button className={styles.primary} disabled={!!busy || !dateDraft.date} onClick={saveDate}>{editingDate ? "Save blocked date" : "Block date"}</button>{editingDate && <button className={styles.secondary} onClick={() => { setEditingDate(null); setDateDraft({ date: "", reason: "" }); }}>Cancel</button>}</div>
        {message.dates && <p className={styles.error} role="alert">{message.dates}</p>}
      </section>
      <section className={styles.configSection}><h2>Maximum reservation capacity</h2><p className={styles.hint}>This limit applies separately to each date, location, meeting point, and timeslot. Lowering it does not remove existing reservations.</p>
        <div className={styles.settingsGrid}><Field label="Maximum reservations" type="number" min={1} value={draftSettings.max_reservations} onChange={(value) => updateSettings("max_reservations", value)} error={errors.settings?.max_reservations} /></div>
        <h3>Existing booking restrictions</h3><div className={styles.settingsGrid}><Field label="Booking horizon (days)" type="number" min={1} value={draftSettings.booking_horizon_days} onChange={(value) => updateSettings("booking_horizon_days", value)} error={errors.settings?.booking_horizon_days} /><Field label="Next-day booking cutoff (Africa/Casablanca)" type="time" value={draftSettings.next_day_cutoff_time} onChange={(value) => updateSettings("next_day_cutoff_time", value)} error={errors.settings?.next_day_cutoff_time} /></div>
        <p className={styles.hint}>Today and past dates cannot be booked. At or after the cutoff, tomorrow cannot be booked.</p><button className={styles.primary} disabled={!!busy || !changedSettings || !positive(draftSettings.booking_horizon_days) || !positive(draftSettings.max_reservations) || !draftSettings.next_day_cutoff_time} onClick={saveSettings}>Save settings</button>{message.settings && <p className={errors.settings && Object.keys(errors.settings).length ? styles.error : styles.success} role="status">{message.settings}</p>}
      </section>
    </div>}
  </main>;
}
