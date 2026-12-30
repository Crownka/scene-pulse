import { normalizeInviteCode } from './sessionStorage';
import type {
  CreateDemoSessionResponse,
  CreateSessionResponse,
  ImportMarkdownResponse,
  JoinSessionResponse,
  SessionSnapshot,
} from './types';

export const DEFAULT_API_URL = 'http://localhost:3333';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return DEFAULT_API_URL;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const body = (await res.json()) as {
      error?: { code?: string; message?: string };
    };
    const code = body.error?.code ?? `HTTP_${res.status}`;
    const message =
      body.error?.message ?? `Erro na API (${res.status} ${res.statusText}).`;
    return new ApiClientError(res.status, code, message);
  } catch {
    return new ApiClientError(
      res.status,
      `HTTP_${res.status}`,
      `Erro na API (${res.status} ${res.statusText}).`,
    );
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return (await res.json()) as T;
}

export async function createDemoSession(
  gmNickname?: string,
): Promise<CreateDemoSessionResponse> {
  return requestJson<CreateDemoSessionResponse>('/api/sessions/demo', {
    method: 'POST',
    body: JSON.stringify(gmNickname ? { gmNickname } : {}),
  });
}

export async function createSession(payload: {
  title?: string;
  systemName?: string;
  gmNickname: string;
  markdown?: string;
}): Promise<CreateSessionResponse> {
  return requestJson<CreateSessionResponse>('/api/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function joinSession(
  inviteCode: string,
  payload: {
    nickname: string;
    gmSecret?: string;
    role?: 'gm' | 'player';
  },
): Promise<JoinSessionResponse> {
  const code = encodeURIComponent(normalizeInviteCode(inviteCode));
  return requestJson<JoinSessionResponse>(`/api/sessions/${code}/join`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSessionSnapshot(
  inviteCode: string,
  token: string,
): Promise<SessionSnapshot> {
  const code = encodeURIComponent(normalizeInviteCode(inviteCode));
  return requestJson<SessionSnapshot>(`/api/sessions/${code}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });
}

export async function importSessionMarkdown(
  inviteCode: string,
  token: string,
  markdown: string,
): Promise<ImportMarkdownResponse> {
  const code = encodeURIComponent(normalizeInviteCode(inviteCode));
  return requestJson<ImportMarkdownResponse>(
    `/api/sessions/${code}/import-markdown`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ markdown }),
    },
  );
}

export async function downloadSessionMarkdown(
  inviteCode: string,
  token: string,
  includePrivate: boolean,
): Promise<{ markdown: string; filename: string }> {
  const code = encodeURIComponent(normalizeInviteCode(inviteCode));
  const query = includePrivate ? '?includePrivate=true' : '?includePrivate=false';
  const url = `${getApiBaseUrl()}/api/sessions/${code}/export-markdown${query}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  const disposition = res.headers.get('content-disposition') ?? '';
  const filenameMatch = /filename="([^"]+)"/i.exec(disposition);
  const filename =
    filenameMatch?.[1] ??
    `scene-pulse-${normalizeInviteCode(inviteCode).toLowerCase()}.md`;
  const markdown = await res.text();

  return { markdown, filename };
}
