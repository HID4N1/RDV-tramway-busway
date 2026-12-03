import { getApiConfig } from '../config/environement';
import { notifyUnauthorized } from './authEvents';
import { fetchWithRetry, fetchWithTimeout } from './http';

const API_PREFIX = '/api/v1/missions';

// --- List response (GET /list/)
export type MissionListItem = {
  id: number;
  mission_identity_key: string | null;
  mission_date: string;
  mission_start: string | null;
  mission_end: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  slot_display: string | null;
  slot: string | null;
  sequence_number: number;
  location_name: string | null;
  location: string | null;
  meeting_point: string | null;
  reservation_count: number;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  agent_username: string | null;
  agent: string | null;
};

// --- Mobile format (GET /agent/, GET /<id>/)
export type Mission = {
  id: string;
  client_name: string;
  adresse: string;
  location: string | null;
  meeting_point: string | null;
  date: string;
  statut: string;
  latitude: number;
  longitude: number;
  paiement: string;
  description: string | null;
  telephone: string;
  timeSlot: string;
  startTime: string;
  endTime: string;
  reservation_count: number;
  focalisation: string;
};

export type GetMissionsParams = {
  start_date?: string;
  end_date?: string;
  location_id?: number;
  meeting_point_id?: number;
  agent_id?: number;
};

export type CreateMissionsParams = {
  status?: 'Pending' | 'Confirmed' | 'Cancelled';
  start_date?: string;
  end_date?: string;
  location_id?: number;
  meeting_point_id?: number;
  max_per_group?: number;
};

export type UpdateMissionParams = {
  status?: 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  feedback?: string | null;
};

export type GetMissionsResponse = {
  success: boolean;
  missions: MissionListItem[];
  total_count: number;
};

export type GetAgentMissionsResponse = {
  missions: Mission[];
};

export type CreateMissionsResponse = {
  success: boolean;
  message: string;
  missions: MissionListItem[];
};

export type UpdateMissionResponse = {
  success: boolean;
  message: string;
  mission: { id: number; status: string; identity_key: string | null };
};

export type AssignMissionsResponse = {
  success: boolean;
  message: string;
  total_missions: number;
  assigned_count?: number;
};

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
      res.statusText ||
      'Une erreur est survenue.';

    const error: Error & { status?: number } = new Error(message);
    error.status = res.status;
    throw error;
  }

  return data as T;
}

/**
 * List missions with optional filters (admin or agent; agents see only their own).
 */
export async function getMissions(
  params: GetMissionsParams = {},
  accessToken?: string | null
): Promise<GetMissionsResponse> {
  const search = new URLSearchParams();
  if (params.start_date) search.set('start_date', params.start_date);
  if (params.end_date) search.set('end_date', params.end_date);
  if (params.location_id != null) search.set('location_id', String(params.location_id));
  if (params.meeting_point_id != null) search.set('meeting_point_id', String(params.meeting_point_id));
  if (params.agent_id != null) search.set('agent_id', String(params.agent_id));
  const query = search.toString();
  return request<GetMissionsResponse>(
    `/list/${query ? `?${query}` : ''}`,
    { method: 'GET', accessToken }
  );
}

/**
 * Get missions for the authenticated agent (mobile format). Agent only.
 */
export async function getAgentMissions(
  accessToken: string
): Promise<GetAgentMissionsResponse> {
  const raw = await request<GetAgentMissionsResponse | { missions?: unknown } | Mission[]>(
    '/agent/',
    {
      method: 'GET',
      accessToken,
    }
  );

  // Handle both wrapped and raw array responses safely
  if (Array.isArray(raw)) {
    return { missions: raw.filter(Boolean) as Mission[] };
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as { missions?: unknown };
    if (Array.isArray(obj.missions)) {
      return { missions: (obj.missions as unknown[]).filter(Boolean) as Mission[] };
    }
  }

  return { missions: [] };
}

/**
 * Get a single mission by id (mobile format). Admin or mission owner.
 */
export async function getMission(
  missionId: number,
  accessToken: string
): Promise<Mission> {
  const raw = await request<Mission | (Partial<Mission> & { id?: string | number })>(
    `/${missionId}/`,
    {
      method: 'GET',
      accessToken,
    }
  );

  // Normalize minimal / partially filled mission payloads into a safe Mission shape
  const safeId =
    (typeof raw.id === 'number' || typeof raw.id === 'string'
      ? String(raw.id)
      : String(missionId)) ?? String(missionId);

  return {
    id: safeId,
    client_name: raw.client_name ?? 'Client',
    adresse: raw.adresse ?? '',
    location: raw.location ?? null,
    meeting_point: raw.meeting_point ?? null,
    date: raw.date ?? new Date().toISOString(),
    statut: raw.statut ?? 'En attente',
    latitude: typeof raw.latitude === 'number' ? raw.latitude : 0,
    longitude: typeof raw.longitude === 'number' ? raw.longitude : 0,
    paiement: raw.paiement ?? 'Non',
    description: raw.description ?? null,
    telephone: raw.telephone ?? '',
    timeSlot: raw.timeSlot ?? '',
    startTime: raw.startTime ?? '',
    endTime: raw.endTime ?? '',
    reservation_count:
      typeof raw.reservation_count === 'number' ? raw.reservation_count : 0,
    focalisation: raw.focalisation ?? '',
  };
}

/**
 * Update mission status and/or feedback. Admin or mission owner.
 */
export async function updateMission(
  missionId: number,
  body: UpdateMissionParams,
  accessToken: string
): Promise<UpdateMissionResponse> {
  return request<UpdateMissionResponse>(`/${missionId}/`, {
    method: 'PATCH',
    body,
    accessToken,
  });
}

/**
 * Create missions from reservation groups or auto-create from pending. Admin only.
 */
export async function createMissions(
  body: CreateMissionsParams,
  accessToken: string
): Promise<CreateMissionsResponse> {
  return request<CreateMissionsResponse>('/create/', {
    method: 'POST',
    body,
    accessToken,
  });
}

/**
 * Trigger assignment of unassigned missions to agents. Admin only.
 */
export async function assignMissions(
  accessToken: string
): Promise<AssignMissionsResponse> {
  return request<AssignMissionsResponse>('/assign/', {
    method: 'POST',
    accessToken,
  });
}
