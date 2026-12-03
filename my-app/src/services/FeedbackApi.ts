import { getApiConfig } from '../config/environement';
import { notifyUnauthorized } from './authEvents';
import { fetchWithRetry, fetchWithTimeout } from './http';

const API_PREFIX = '/api/v1/notifications';

export type FeedbackType = 'simple_feedback' | 'problem_report';

export type SendFeedbackBody = {
  type: FeedbackType;
  message: string;
};

export type SendFeedbackResponse = {
  status: string;
  message: string;
  notification_ids: number[];
};

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: Record<string, unknown>;
  accessToken?: string | null;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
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
      data.error ||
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
 * Agent-only: send a feedback message to admins.
 * POST /api/v1/notifications/feedback/
 */
export async function sendFeedback(
  body: SendFeedbackBody,
  accessToken: string
): Promise<SendFeedbackResponse> {
  return request<SendFeedbackResponse>('/feedback/', {
    method: 'POST',
    body,
    accessToken,
  });
}
