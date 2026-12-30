import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { PARTICIPANT_ROLES, type ParticipantRole } from '../domain/session/types.js';

const TOKEN_VERSION = 'sp1';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MIN_PROD_SECRET_LENGTH = 32;
const DEV_FALLBACK_SECRET =
  'scene-pulse-dev-only-token-secret-replace-in-production-0001';

const tokenPayloadSchema = z.object({
  sessionId: z.string().min(1),
  participantId: z.string().min(1),
  role: z.enum(PARTICIPANT_ROLES),
  nickname: z.string().min(1).max(64),
  iat: z.number().int(),
  exp: z.number().int(),
});

export interface ParticipantTokenClaims {
  sessionId: string;
  participantId: string;
  role: ParticipantRole;
  nickname: string;
}

export interface VerifiedParticipantToken extends ParticipantTokenClaims {
  iat: number;
  exp: number;
}

export interface TokenService {
  signToken(claims: ParticipantTokenClaims, ttlSeconds?: number): string;
  verifyToken(token: string): VerifiedParticipantToken | null;
  readonly usesFallbackSecret: boolean;
}

export interface TokenServiceOptions {
  secret?: string;
  nodeEnv?: string;
  defaultTtlSeconds?: number;
}

function resolveSecret(options?: TokenServiceOptions): {
  secret: string;
  usesFallbackSecret: boolean;
} {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const configured = (options?.secret ?? process.env.SESSION_TOKEN_SECRET ?? '').trim();

  if (configured.length > 0) {
    if (nodeEnv === 'production' && configured.length < MIN_PROD_SECRET_LENGTH) {
      throw new Error(
        `SESSION_TOKEN_SECRET em produção deve ter pelo menos ${MIN_PROD_SECRET_LENGTH} caracteres.`,
      );
    }
    return { secret: configured, usesFallbackSecret: false };
  }

  if (nodeEnv === 'production') {
    throw new Error(
      'SESSION_TOKEN_SECRET é obrigatório em produção (NODE_ENV=production).',
    );
  }

  return { secret: DEV_FALLBACK_SECRET, usesFallbackSecret: true };
}

function computeSignature(signingInput: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(signingInput).digest();
}

export function createTokenService(options?: TokenServiceOptions): TokenService {
  const { secret, usesFallbackSecret } = resolveSecret(options);
  const defaultTtl = options?.defaultTtlSeconds ?? DEFAULT_TTL_SECONDS;

  return {
    usesFallbackSecret,

    signToken(claims: ParticipantTokenClaims, ttlSeconds = defaultTtl): string {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const payload: VerifiedParticipantToken = {
        sessionId: claims.sessionId,
        participantId: claims.participantId,
        role: claims.role,
        nickname: claims.nickname,
        iat: nowSeconds,
        exp: nowSeconds + ttlSeconds,
      };

      const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
        'base64url',
      );
      const signingInput = `${TOKEN_VERSION}.${encodedPayload}`;
      const signature = computeSignature(signingInput, secret).toString('base64url');
      return `${signingInput}.${signature}`;
    },

    verifyToken(token: string): VerifiedParticipantToken | null {
      if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
        return null;
      }

      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }

      const [version, encodedPayload, encodedSignature] = parts;
      if (version !== TOKEN_VERSION || !encodedPayload || !encodedSignature) {
        return null;
      }

      const signingInput = `${version}.${encodedPayload}`;
      const expectedSig = computeSignature(signingInput, secret);
      const providedSig = Buffer.from(encodedSignature, 'base64url');

      if (providedSig.length !== expectedSig.length) {
        return null;
      }

      if (!timingSafeEqual(providedSig, expectedSig)) {
        return null;
      }

      let rawJson: unknown;
      try {
        const decoded = Buffer.from(encodedPayload, 'base64url').toString('utf8');
        rawJson = JSON.parse(decoded);
      } catch {
        return null;
      }

      const parsed = tokenPayloadSchema.safeParse(rawJson);
      if (!parsed.success) {
        return null;
      }

      const nowSeconds = Math.floor(Date.now() / 1000);
      if (parsed.data.exp <= nowSeconds) {
        return null;
      }

      return parsed.data;
    },
  };
}
