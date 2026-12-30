import type { StoredSessionAuth } from './types';

const STORAGE_PREFIX = 'scene-pulse:session:';

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

function getKey(inviteCode: string): string {
  return `${STORAGE_PREFIX}${normalizeInviteCode(inviteCode)}`;
}

export function saveStoredSessionAuth(auth: StoredSessionAuth): void {
  if (typeof window === 'undefined') {
    return;
  }
  const normalized: StoredSessionAuth = {
    ...auth,
    inviteCode: normalizeInviteCode(auth.inviteCode),
  };
  try {
    window.sessionStorage.setItem(
      getKey(normalized.inviteCode),
      JSON.stringify(normalized),
    );
  } catch {
    // Ignore storage quota or private mode restrictions gracefully
  }
}

export function loadStoredSessionAuth(
  inviteCode: string,
): StoredSessionAuth | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(getKey(inviteCode));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredSessionAuth>;
    if (
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      (parsed.role === 'gm' || parsed.role === 'player') &&
      typeof parsed.nickname === 'string' &&
      typeof parsed.inviteCode === 'string'
    ) {
      return {
        token: parsed.token,
        role: parsed.role,
        nickname: parsed.nickname,
        inviteCode: normalizeInviteCode(parsed.inviteCode),
        ...(typeof parsed.gmSecret === 'string' && parsed.gmSecret.length > 0
          ? { gmSecret: parsed.gmSecret }
          : {}),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearStoredSessionAuth(inviteCode: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(getKey(inviteCode));
  } catch {
    // Ignore
  }
}
