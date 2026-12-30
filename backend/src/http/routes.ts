import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { PARTICIPANT_ROLES } from '../domain/session/types.js';
import type { SessionRealtimeHub } from '../realtime/socketServer.js';
import type { SessionRepository } from '../repositories/SessionRepository.js';
import type { TokenService } from '../security/sessionToken.js';
import type { SessionService } from '../services/SessionService.js';
import { authenticateRequest } from './auth.js';

const inviteCodeParamsSchema = z.object({
  inviteCode: z.string().trim().min(1).max(16),
});

const createSessionBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    systemName: z.string().trim().min(1).max(120).optional(),
    gmNickname: z.string().trim().min(1).max(64),
    markdown: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const hasMarkdown =
      typeof data.markdown === 'string' && data.markdown.trim().length > 0;
    if (!hasMarkdown) {
      if (!data.title) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['title'],
          message: 'title é obrigatório quando markdown não é fornecido.',
        });
      }
      if (!data.systemName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['systemName'],
          message: 'systemName é obrigatório quando markdown não é fornecido.',
        });
      }
    }
  });

const createDemoSessionBodySchema = z.object({
  gmNickname: z.string().trim().min(1).max(64).optional(),
});

const joinSessionBodySchema = z.object({
  nickname: z.string().trim().min(1).max(64),
  gmSecret: z.string().trim().min(1).max(256).optional(),
  role: z.enum(PARTICIPANT_ROLES).optional(),
});

const importMarkdownBodySchema = z.object({
  markdown: z.string().min(1, 'O campo markdown não pode estar vazio.'),
});

const exportMarkdownQuerySchema = z.object({
  includePrivate: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export interface RegisterRoutesDeps {
  repository: SessionRepository;
  sessionService: SessionService;
  tokenService: TokenService;
  realtimeHub: SessionRealtimeHub;
}

export function registerHttpRoutes(
  app: FastifyInstance,
  deps: RegisterRoutesDeps,
): void {
  const { repository, sessionService, tokenService, realtimeHub } = deps;

  app.get('/health', async () => {
    return {
      status: 'ok',
      storage: repository.storageMode,
      timestamp: new Date().toISOString(),
    };
  });

  app.post('/api/sessions', async (request, reply) => {
    const body = createSessionBodySchema.parse(request.body ?? {});
    const created = await sessionService.createSession(body);

    return reply.status(201).send({
      session: created.session,
      gmSecret: created.gmSecret,
      token: created.token,
      warnings: created.warnings,
      participant: created.participant,
      state: created.state,
    });
  });

  app.post('/api/sessions/demo', async (request, reply) => {
    const body = createDemoSessionBodySchema.parse(request.body ?? {});
    const demo = await sessionService.createDemoSession(body.gmNickname);

    return reply.status(201).send({
      session: demo.session,
      gmSecret: demo.gmSecret,
      gmToken: demo.gmToken,
      playerInviteCode: demo.playerInviteCode,
      state: demo.state,
      warnings: demo.warnings,
    });
  });

  app.post('/api/sessions/:inviteCode/join', async (request, reply) => {
    const params = inviteCodeParamsSchema.parse(request.params);
    const body = joinSessionBodySchema.parse(request.body ?? {});

    const joined = await sessionService.joinSession(params.inviteCode, body);
    realtimeHub.broadcastParticipantsUpdated(joined.sessionId, joined.participants);

    return reply.status(200).send({
      token: joined.token,
      participant: joined.participant,
      state: joined.state,
    });
  });

  app.get('/api/sessions/:inviteCode', async (request, reply) => {
    const auth = await authenticateRequest(request, tokenService, repository);
    const params = inviteCodeParamsSchema.parse(request.params);
    const snapshot = await sessionService.getSessionSnapshot(
      params.inviteCode,
      auth,
    );

    return reply.status(200).send(snapshot);
  });

  app.post(
    '/api/sessions/:inviteCode/import-markdown',
    async (request, reply) => {
      const auth = await authenticateRequest(request, tokenService, repository);
      const params = inviteCodeParamsSchema.parse(request.params);
      const body = importMarkdownBodySchema.parse(request.body ?? {});

      const imported = await sessionService.importMarkdown(
        params.inviteCode,
        auth,
        body.markdown,
      );

      realtimeHub.broadcastSessionUpdated(
        imported.sessionId,
        imported.gmState,
        imported.playerState,
      );

      return reply.status(200).send({
        state: imported.gmState,
        warnings: imported.warnings,
      });
    },
  );

  app.get(
    '/api/sessions/:inviteCode/export-markdown',
    async (request, reply) => {
      const auth = await authenticateRequest(request, tokenService, repository);
      const params = inviteCodeParamsSchema.parse(request.params);
      const query = exportMarkdownQuerySchema.parse(request.query ?? {});

      const exported = await sessionService.exportMarkdown(
        params.inviteCode,
        auth,
        query.includePrivate,
      );

      return reply
        .status(200)
        .header('Content-Type', 'text/markdown; charset=utf-8')
        .header(
          'Content-Disposition',
          `attachment; filename="${exported.filename}"`,
        )
        .send(exported.markdown);
    },
  );
}
