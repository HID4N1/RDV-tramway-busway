import { getApiConfig } from '../config/environement';
import { notifyUnauthorized } from './authEvents';
import { fetchWithRetry, fetchWithTimeout } from './http';
import type { Reservation } from '../types';

const API_PREFIX = '/api/v1/reservation';

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: Record<string, unknown>;
  accessToken?: string | null;
};

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { baseUrl, timeoutMs } = getApiConfig();
  const url = `${baseUrl}${API_PREFIX}${path}`;
  const { body, headers: optHeaders, accessToken, ...rest } = options;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(optHeaders ?? {}),
  };
  const res = await fetchWithRetry(() =>
    fetchWithTimeout(url, {
      ...rest,
      headers,
      body: body != null ? JSON.stringify(body) : undefined,
      timeoutMs,
    })
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorized();
    }

    const message =
      (data.detail && (typeof data.detail === 'string' ? data.detail : data.detail[0])) ||
      data.message ||
      data.error ||
      res.statusText ||
      'Une erreur est survenue.';

    const error: Error & { status?: number } = new Error(message);
    error.status = res.status;
    throw error;
  }

  return data as T;
}

export type ExtractReceiptResponse = {
  text: string;
  confidence: number;
  numero_support?: string;
  total?: number;
};

export type ReservationSupportPayload = {
  numeroSupport: string;
  total?: number;
  ticketImageUri?: string;
};

/**
 * Get reservations for a mission.
 * GET /api/v1/reservation/?mission_id=<missionId>
 */
export async function getReservationsByMission(
  missionId: number,
  accessToken?: string | null
): Promise<Reservation[]> {
  const path = `/?mission_id=${encodeURIComponent(missionId)}`;
  const raw = await request<
    Reservation[] | { data?: unknown; reservations?: unknown }
  >(path, { method: 'GET', accessToken });

  // Most defensive parsing possible: always fall back to [] on unexpected shapes
  if (Array.isArray(raw)) {
    return raw.filter(Boolean) as Reservation[];
  }

  if (raw && typeof raw === 'object') {
    const withData = raw as { data?: unknown };
    const withReservations = raw as { reservations?: unknown };

    if (Array.isArray(withData.data)) {
      return (withData.data as unknown[]).filter(Boolean) as Reservation[];
    }

    if (Array.isArray(withReservations.reservations)) {
      return (withReservations.reservations as unknown[]).filter(Boolean) as Reservation[];
    }
  }

  return [];
}

/**
 * Extracts receipt text and metadata from an uploaded image.
 * POST /api/v1/reservation/ocr/
 */
export async function extractReceiptText(
  imageUri: string,
  accessToken?: string | null
): Promise<ExtractReceiptResponse> {
  const { baseUrl, timeoutMs } = getApiConfig();
  const url = `${baseUrl}/api/v1/reservation/ocr/extract/`;
  const headers: HeadersInit = {
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };

  const res = await fetchWithRetry(() => {
    const formData = new FormData();
    formData.append(
      'image',
      {
        uri: imageUri,
        name: 'receipt.jpg',
        type: 'image/jpeg',
      } as unknown as Blob
    );
    return fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: formData,
      timeoutMs,
    });
  });

  const data = (await res.json().catch(() => ({}))) as Partial<ExtractReceiptResponse> | any;

  if (!res.ok) {
    const message =
      (data.detail && (typeof data.detail === 'string' ? data.detail : data.detail[0])) ||
      data.message ||
      data.error ||
      res.statusText ||
      'Une erreur est survenue lors de l’analyse du reçu.';
    throw new Error(message);
  }

  return {
    text: data.text ?? '',
    confidence: typeof data.confidence === 'number' ? data.confidence : 0,
    numero_support: data.numero_support,
    total: data.total,
  };
}

/**
 * Update reservation support data (numero_support, total, ticket_image).
 * PATCH /api/v1/reservation/<reservationId>/support/
 *
 * Accepts multipart/form-data when an image is included.
 */
export async function updateReservationSupport(
  reservationId: string | number,
  payload: ReservationSupportPayload,
  accessToken?: string | null
): Promise<void> {
  const { baseUrl, timeoutMs } = getApiConfig();
  const url = `${baseUrl}${API_PREFIX}/${reservationId}/support/`;
  const headers: HeadersInit = {
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };

  const res = await fetchWithRetry(() => {
    const formData = new FormData();
    formData.append('numeroSupport', payload.numeroSupport);
    if (typeof payload.total === 'number') {
      formData.append('total', payload.total.toString());
    }
    if (payload.ticketImageUri) {
      formData.append(
        'ticketImage',
        {
          uri: payload.ticketImageUri,
          name: 'ticket.jpg',
          type: 'image/jpeg',
        } as unknown as Blob
      );
    }
    return fetchWithTimeout(url, {
      method: 'PATCH',
      headers,
      body: formData,
      timeoutMs,
    });
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      (data.detail && (typeof data.detail === 'string' ? data.detail : data.detail[0])) ||
      data.message ||
      data.error ||
      res.statusText ||
      'Une erreur est survenue lors de la mise à jour du reçu.';
    throw new Error(message);
  }
}

/**
 * Update reservation status (Confirmée or Annulée).
 * PATCH /api/v1/reservation/<reservationId>/
 *
 * Optionally, you can pass:
 * - cancelReason: when statut = 'Annulée'
 * - numeroSupport / total: when confirming with receipt information
 */
export async function updateReservationStatus(
  reservationId: string | number,
  statut: 'Confirmée' | 'Annulée',
  accessToken?: string | null,
  cancelReason?: string,
  numeroSupport?: string,
  total?: number
): Promise<void> {
  const body: Record<string, unknown> = { status: statut };

  if (cancelReason) {
    body.cancel_reason = cancelReason;
  }

  if (numeroSupport) {
    body.numero_support = numeroSupport;
  }

  if (typeof total === 'number') {
    body.total = total;
  }

  await request(`/${reservationId}/`, {
    method: 'PATCH',
    body,
    accessToken,
  });
}
