import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { ZodType, ZodTypeDef } from 'zod';
import type {
  GmSessionProjection,
  ParticipantRecord,
  PlayerSessionProjection,
} from '../domain/session/types.js';
import type { SessionRepository } from '../repositories/SessionRepository.js';
import type {
  TokenService,
  VerifiedParticipantToken,
} from '../security/sessionToken.js';
import { AppError } from '../services/errors.js';
import type { SessionService } from '../services/SessionService.js';
import { gmRoom, playersRoom } from './rooms.js';
import {
  clockCreatePayloadSchema,
  clockDeletePayloadSchema,
  clockTickPayloadSchema,
  clockToggleVisibilityPayloadSchema,
  diceRollPayloadSchema,
  moodSetPayloadSchema,
  noteAddPayloadSchema,
  sceneActivatePayloadSchema,
} from './schemas.js';

export type SocketAckResponse<T extends Record<string, unknown> = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: string; message: string } };

type AckCallback = (response: SocketAckResponse) => void;

interface SocketData {
  auth?: VerifiedParticipantToken;
}

export interface SessionRealtimeHub {
  broadcastParticipantsUpdated(
    sessionId: string,
    participants: readonly ParticipantRecord[],
  ): void;
  broadcastSessionUpdated(
    sessionId: string,
    gmState: GmSessionProjection,
    playerState: PlayerSessionProjection,
  ): void;
}

function replyAck(ack: unknown, response: SocketAckResponse): void {
  if (typeof ack === 'function') {
    (ack as AckCallback)(response);
  }
}

function toSocketError(error: unknown): { code: string; message: string } {
  if (error instanceof AppError) {
    return { code: error.code, message: error.message };
  }
  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Erro interno ao processar evento em tempo real.',
  };
}

function parsePayload<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  rawPayload: unknown,
): { success: true; data: T } | { success: false; error: { code: string; message: string } } {
  const parsed = schema.safeParse(rawPayload);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'payload'}: ${issue.message}`)
      .join('; ');
    return {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: `Payload inválido: ${details}`,
      },
    };
  }
  return { success: true, data: parsed.data };
}

export function attachRealtimeServer(
  io: SocketIOServer,
  sessionService: SessionService,
  tokenService: TokenService,
  repository: SessionRepository,
): SessionRealtimeHub {
  const activeConnections = new Map<string, number>();

  const hub: SessionRealtimeHub = {
    broadcastParticipantsUpdated(sessionId, participants) {
      io.to(gmRoom(sessionId)).emit('participants:updated', { participants });
      io.to(playersRoom(sessionId)).emit('participants:updated', { participants });
    },

    broadcastSessionUpdated(sessionId, gmState, playerState) {
      io.to(gmRoom(sessionId)).emit('session:updated', { state: gmState });
      io.to(playersRoom(sessionId)).emit('session:updated', { state: playerState });
    },
  };

  io.use(async (socket: Socket, next) => {
    try {
      const authPayload = socket.handshake.auth as { token?: unknown } | undefined;
      const rawToken = authPayload?.token;
      if (typeof rawToken !== 'string' || rawToken.trim().length === 0) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const verified = tokenService.verifyToken(rawToken.trim());
      if (!verified) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const participant = await repository.findParticipantById(
        verified.sessionId,
        verified.participantId,
      );
      if (!participant || participant.role !== verified.role) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      (socket.data as SocketData).auth = verified;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const auth = (socket.data as SocketData).auth;
    if (!auth) {
      socket.disconnect(true);
      return;
    }

    const sessionId = auth.sessionId;
    const roleRoom = auth.role === 'gm' ? gmRoom(sessionId) : playersRoom(sessionId);
    const presenceKey = `${sessionId}:${auth.participantId}`;

    // Join role-specific room immediately before any async operations.
    void socket.join(roleRoom);

    const currentCount = activeConnections.get(presenceKey) ?? 0;
    activeConnections.set(presenceKey, currentCount + 1);

    // Register all event handlers synchronously to avoid race conditions with fast clients.
    socket.on('scene:activate', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(sceneActivatePayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const result = await sessionService.activateScene(auth, parsed.data.sceneId);

        io.to(gmRoom(sessionId)).emit('scene:activated', {
          activeSceneId: result.session.activeSceneId,
          currentMood: result.session.currentMood,
          scene: result.gmScene,
          event: result.event,
        });
        io.to(playersRoom(sessionId)).emit('scene:activated', {
          activeSceneId: result.session.activeSceneId,
          currentMood: result.session.currentMood,
          scene: result.playerScene,
          event: result.event,
        });

        io.to(gmRoom(sessionId)).emit('event:created', { event: result.event });
        io.to(playersRoom(sessionId)).emit('event:created', { event: result.event });

        replyAck(ack, {
          ok: true,
          activeSceneId: result.session.activeSceneId,
          currentMood: result.session.currentMood,
          scene: result.gmScene,
          event: result.event,
        });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('mood:set', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(moodSetPayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const result = await sessionService.setMood(auth, parsed.data.mood);

        io.to(gmRoom(sessionId)).emit('mood:updated', {
          currentMood: result.currentMood,
        });
        io.to(playersRoom(sessionId)).emit('mood:updated', {
          currentMood: result.currentMood,
        });

        replyAck(ack, { ok: true, currentMood: result.currentMood });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('clock:create', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(clockCreatePayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const clock = await sessionService.createClock(auth, parsed.data);

        io.to(gmRoom(sessionId)).emit('clock:created', { clock });
        if (clock.visibility === 'public') {
          io.to(playersRoom(sessionId)).emit('clock:created', { clock });
        }

        replyAck(ack, { ok: true, clock });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('clock:tick', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(clockTickPayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const result = await sessionService.tickClock(
          auth,
          parsed.data.clockId,
          parsed.data.delta,
        );

        const updatePayload = {
          clock: result.clock,
          previousFilled: result.previousFilled,
          event: result.event,
        };

        io.to(gmRoom(sessionId)).emit('clock:updated', updatePayload);
        io.to(gmRoom(sessionId)).emit('event:created', { event: result.event });

        if (
          result.clock.visibility === 'public' &&
          result.event.visibility === 'public'
        ) {
          io.to(playersRoom(sessionId)).emit('clock:updated', updatePayload);
          io.to(playersRoom(sessionId)).emit('event:created', {
            event: result.event,
          });
        }

        replyAck(ack, {
          ok: true,
          clock: result.clock,
          previousFilled: result.previousFilled,
          event: result.event,
        });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on(
      'clock:toggleVisibility',
      async (rawPayload: unknown, ack?: unknown) => {
        const parsed = parsePayload(
          clockToggleVisibilityPayloadSchema,
          rawPayload,
        );
        if (!parsed.success) {
          replyAck(ack, { ok: false, error: parsed.error });
          return;
        }

        try {
          const result = await sessionService.toggleClockVisibility(
            auth,
            parsed.data.clockId,
          );

          hub.broadcastSessionUpdated(sessionId, result.gmState, result.playerState);

          if (result.clock.visibility === 'public') {
            io.to(playersRoom(sessionId)).emit('clock:created', {
              clock: result.clock,
            });
          } else {
            io.to(playersRoom(sessionId)).emit('clock:deleted', {
              clockId: result.clock.id,
            });
          }

          replyAck(ack, {
            ok: true,
            clock: result.clock,
            previousVisibility: result.previousVisibility,
          });
        } catch (error) {
          replyAck(ack, { ok: false, error: toSocketError(error) });
        }
      },
    );

    socket.on('clock:delete', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(clockDeletePayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const deletedClock = await sessionService.deleteClock(
          auth,
          parsed.data.clockId,
        );

        io.to(gmRoom(sessionId)).emit('clock:deleted', {
          clockId: deletedClock.id,
        });
        if (deletedClock.visibility === 'public') {
          io.to(playersRoom(sessionId)).emit('clock:deleted', {
            clockId: deletedClock.id,
          });
        }

        replyAck(ack, { ok: true, clockId: deletedClock.id });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('dice:roll', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(diceRollPayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const result = await sessionService.rollDice(auth, parsed.data);

        const rollBroadcast = {
          mode: result.mode,
          roll: result.roll,
          event: result.event,
        };

        io.to(gmRoom(sessionId)).emit('dice:rolled', rollBroadcast);
        io.to(gmRoom(sessionId)).emit('event:created', { event: result.event });

        if (!result.secret && result.event.visibility === 'public') {
          io.to(playersRoom(sessionId)).emit('dice:rolled', rollBroadcast);
          io.to(playersRoom(sessionId)).emit('event:created', {
            event: result.event,
          });
        }

        replyAck(ack, {
          ok: true,
          mode: result.mode,
          roll: result.roll,
          event: result.event,
        });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('note:add', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = parsePayload(noteAddPayloadSchema, rawPayload);
      if (!parsed.success) {
        replyAck(ack, { ok: false, error: parsed.error });
        return;
      }

      try {
        const event = await sessionService.addNote(auth, parsed.data);

        io.to(gmRoom(sessionId)).emit('event:created', { event });
        if (event.visibility === 'public') {
          io.to(playersRoom(sessionId)).emit('event:created', { event });
        }

        replyAck(ack, { ok: true, event });
      } catch (error) {
        replyAck(ack, { ok: false, error: toSocketError(error) });
      }
    });

    socket.on('disconnect', () => {
      const remaining = (activeConnections.get(presenceKey) ?? 1) - 1;
      if (remaining > 0) {
        activeConnections.set(presenceKey, remaining);
        return;
      }

      activeConnections.delete(presenceKey);
      void sessionService
        .setParticipantOnline(sessionId, auth.participantId, false)
        .then((participants) => {
          hub.broadcastParticipantsUpdated(sessionId, participants);
        })
        .catch(() => {
          // Ignore errors during disconnect cleanup (e.g., server shutting down)
        });
    });

    // Persist online presence and broadcast participants:updated
    void sessionService
      .setParticipantOnline(sessionId, auth.participantId, true)
      .then((participants) => {
        hub.broadcastParticipantsUpdated(sessionId, participants);
      })
      .catch(() => {
        // Ignore transient presence errors
      });
  });

  return hub;
}
