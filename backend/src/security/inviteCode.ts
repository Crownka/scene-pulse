import { randomInt } from 'node:crypto';

// 32 unambiguous uppercase alphanumeric characters (excludes 0/O and 1/I)
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;

export function generateInviteCode(length = INVITE_CODE_LENGTH): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const index = randomInt(0, INVITE_CODE_ALPHABET.length);
    code += INVITE_CODE_ALPHABET[index];
  }
  return code;
}

export function normalizeInviteCode(rawCode: string): string {
  return rawCode.trim().toUpperCase();
}
