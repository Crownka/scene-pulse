import { describe, expect, it } from 'vitest';
import {
  createTokenService,
  generateGmSecret,
  generateInviteCode,
  hashGmSecret,
  INVITE_CODE_LENGTH,
  normalizeInviteCode,
  verifyGmSecret,
} from '../src/security/index.js';

describe('security module', () => {
  describe('inviteCode', () => {
    it('generates 6-char codes without ambiguous characters (0, O, 1, I)', () => {
      for (let i = 0; i < 200; i += 1) {
        const code = generateInviteCode();
        expect(code).toHaveLength(INVITE_CODE_LENGTH);
        expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
        expect(code).not.toMatch(/[0O1I]/);
      }
      expect(normalizeInviteCode(' ab2c3d ')).toBe('AB2C3D');
    });
  });

  describe('gmSecret (scrypt + timingSafeEqual)', () => {
    it('hashes with per-secret random salt and verifies matching secrets only', async () => {
      const secret = generateGmSecret();
      expect(secret.length).toBeGreaterThanOrEqual(32);

      const hash1 = await hashGmSecret(secret);
      const hash2 = await hashGmSecret(secret);
      expect(hash1).not.toBe(hash2);
      expect(hash1.startsWith('scrypt$')).toBe(true);

      expect(await verifyGmSecret(secret, hash1)).toBe(true);
      expect(await verifyGmSecret(secret, hash2)).toBe(true);
      expect(await verifyGmSecret(`${secret}x`, hash1)).toBe(false);
      expect(await verifyGmSecret('', hash1)).toBe(false);
      expect(await verifyGmSecret(secret, 'invalid-hash')).toBe(false);
    });
  });

  describe('sessionToken (HMAC-SHA256)', () => {
    it('signs and verifies participant tokens and rejects tampered or expired tokens', () => {
      const tokenService = createTokenService({
        secret: 'test-secret-with-at-least-32-characters-long',
        nodeEnv: 'test',
      });

      const token = tokenService.signToken({
        sessionId: 'sess-1',
        participantId: 'part-1',
        role: 'gm',
        nickname: 'Mestre',
      });

      const verified = tokenService.verifyToken(token);
      expect(verified).toMatchObject({
        sessionId: 'sess-1',
        participantId: 'part-1',
        role: 'gm',
        nickname: 'Mestre',
      });

      // Tampering with payload invalidates signature
      const parts = token.split('.');
      const forgedPayload = Buffer.from(
        JSON.stringify({
          sessionId: 'sess-1',
          participantId: 'part-1',
          role: 'gm',
          nickname: 'Hacker',
          iat: verified!.iat,
          exp: verified!.exp,
        }),
        'utf8',
      ).toString('base64url');
      expect(tokenService.verifyToken(`${parts[0]}.${forgedPayload}.${parts[2]}`)).toBeNull();

      // Different secret fails verification
      const otherService = createTokenService({
        secret: 'another-completely-different-secret-32-chars',
        nodeEnv: 'test',
      });
      expect(otherService.verifyToken(token)).toBeNull();

      // Expired token fails verification
      const expired = tokenService.signToken(
        {
          sessionId: 'sess-1',
          participantId: 'part-1',
          role: 'player',
          nickname: 'Nadia',
        },
        -10,
      );
      expect(tokenService.verifyToken(expired)).toBeNull();
    });

    it('requires strong SESSION_TOKEN_SECRET in production and allows dev fallback outside production', () => {
      expect(() =>
        createTokenService({ secret: '', nodeEnv: 'production' }),
      ).toThrow(/SESSION_TOKEN_SECRET/);

      expect(() =>
        createTokenService({ secret: 'too-short', nodeEnv: 'production' }),
      ).toThrow(/32/);

      const devService = createTokenService({ secret: '', nodeEnv: 'development' });
      expect(devService.usesFallbackSecret).toBe(true);
    });
  });
});
