"use client";
/* eslint-disable @next/next/no-img-element -- The image is a private blob fetched with the admin session. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { dateLabel, reservationsRequest, slotLabel, statusLabels, timestampLabel, typeLabels, type ReservationDetail, ReservationApiError } from "../reservations-api";
import styles from "../reservations.module.css";

function Value({ label, children }: { label: string; children?: React.ReactNode }) {
  return <div className={styles.value}><dt>{label}</dt><dd>{children || "—"}</dd></div>;
}

export default function ReservationDetails({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const [detail, setDetail] = useState<ReservationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReservationApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) { setLoading(true); setError(null); setDetail(null); } });
    reservationsRequest<ReservationDetail>(id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setDetail(result); setLoading(false); } })
      .catch((reason) => { if (!controller.signal.aborted) { setError(reason); setLoading(false); } });
    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    if (!detail?.has_request_image) return;
    const controller = new AbortController();
    fetch(`/api/admin/reservations/${id}/image`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("Private image could not be loaded."); return response.blob(); })
      .then((blob) => { if (!controller.signal.aborted) setImageUrl(URL.createObjectURL(blob)); })
      .catch(() => { if (!controller.signal.aborted) setImageError("Private image could not be loaded."); });
    return () => controller.abort();
  }, [detail?.has_request_image, id, retry]);
  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, [imageUrl]);

  const back = `/admin/reservations${query ? `?${query}` : ""}`;
  const personal = detail?.personal_information;
  return <main className={styles.page}>
    <div className={styles.detailHeading}><Link href={back}>← Back to reservations</Link><h1>Reservation details</h1></div>
    {loading && <div className={styles.state} role="status">Loading details…</div>}
    {error && <div className={styles.error} role="alert">{error.status === 401 ? <>Session expired. <Link href="/login">Sign in again</Link>.</> : error.status === 403 ? "Access denied." : error.status === 404 ? "Reservation not found." : error.message} <button onClick={() => setRetry((value) => value + 1)}>Retry</button></div>}
    {detail && <div className={styles.sections}>
      <section><h2>Booking</h2><dl className={styles.grid}><Value label="Reference">{detail.reference}</Value><Value label="Created at">{timestampLabel(detail.created_at)}</Value><Value label="Booking source">{detail.booking_source === "PLATFORM" ? "Platform" : detail.booking_source}</Value><Value label="Status"><span className={`${styles.badge} ${styles[detail.status.toLowerCase()]}`}>{statusLabels[detail.status]}</span></Value><Value label="Mission assignment"><span className={`${styles.badge} ${detail.assignment === "ASSIGNED" ? styles.assigned : styles.unassigned}`}>{detail.assignment === "ASSIGNED" ? "Assigned" : "Unassigned"}</span></Value><Value label="Mission reference">—</Value>{detail.status === "CANCELLED" && <><Value label="Cancellation reason">{detail.cancellation_reason === "NO_SHOW" ? "No-show" : detail.cancellation_reason}</Value><Value label="Cancelled at">{timestampLabel(detail.cancelled_at)}</Value></>}{detail.status === "COMPLETED" && <Value label="Completed at">{timestampLabel(detail.completed_at)}</Value>}</dl></section>
      <section><h2>Submitted personal information</h2><dl className={styles.grid}><Value label="Name">{[personal?.first_name, personal?.last_name].filter(Boolean).join(" ")}</Value><Value label="Email">{personal?.email}</Value><Value label="Phone">{personal?.phone}</Value><Value label="Category">{personal?.category === "student" ? "Student" : personal?.category === "employee" ? "Employee" : personal?.category}</Value><Value label="Educational establishment">{personal?.educational_establishment}</Value><Value label="Workplace">{personal?.workplace}</Value></dl></section>
      <section><h2>Appointment</h2><dl className={styles.grid}><Value label="Type">{typeLabels[detail.appointment_type]}</Value><Value label="Card serial number">{detail.subscription_card_serial_number}</Value><Value label="Location">{detail.location_name}</Value><Value label="Meeting point">{detail.meeting_point_name}</Value><Value label="Date">{dateLabel(detail.appointment_date)}</Value><Value label="Time slot">{slotLabel(detail.timeslot_start, detail.timeslot_end)}</Value>{detail.appointment_type === "CARD_DELIVERY" && <Value label="Document collection">{detail.original_collection ? <Link href={`/admin/reservations/${detail.original_collection}${query ? `?${query}` : ""}`}>{detail.original_collection_reference || `Reservation #${detail.original_collection}`} →</Link> : "—"}</Value>}</dl>{detail.has_request_image && <div className={styles.proof}><h3>Submitted request image</h3>{imageUrl ? <a href={imageUrl} target="_blank" rel="noopener noreferrer" aria-label="Open private request image">{/* Blob URL from the authenticated endpoint cannot be optimized by Next Image. */}<img src={imageUrl} alt="Submitted request document" /></a> : imageError ? <p role="alert">{imageError} <button onClick={() => { setImageError(""); setRetry((value) => value + 1); }}>Retry</button></p> : <p>Loading private image…</p>}</div>}</section>
      <section><h2>Processing and mission</h2><dl className={styles.grid}><Value label="Processed by">{detail.processed_by_name}</Value><Value label="Last updated">{timestampLabel(detail.updated_at)}</Value><Value label="Processing proof">—</Value><Value label="Mission details">{detail.assignment === "ASSIGNED" ? "Unavailable" : "No mission assigned"}</Value></dl></section>
    </div>}
  </main>;
}
