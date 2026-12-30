import type { FastifyRequest } from 'fastify';
import type { SessionRepository } from '../repositories/SessionRepository.js';
import type {
  TokenService,
  VerifiedParticipantToken,
} from '../security/sessionToken.js';
import { AppError } from '../services/errors.js';

export async function authenticateRequest(
  request: FastifyRequest,
  tokenService: TokenService,
  repository: SessionRepository,
): Promise<VerifiedParticipantToken> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Token de autenticação Bearer ausente ou inválido.',
    );
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (rawToken.length === 0) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Token de autenticação Bearer vazio.',
    );
  }

  const verified = tokenService.verifyToken(rawToken);
  if (!verified) {
    throw new AppError(
      401,
      'INVALID_TOKEN',
      'Token de sessão inválido ou expirado.',
    );
  }

  const participant = await repository.findParticipantById(
    verified.sessionId,
    verified.participantId,
  );
  if (!participant || participant.role !== verified.role) {
    throw new AppError(
      401,
      'INVALID_TOKEN',
      'Participante associado ao token não encontrado.',
    );
  }

  return verified;
}
