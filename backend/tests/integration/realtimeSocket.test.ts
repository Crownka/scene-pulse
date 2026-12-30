import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type ScenePulseApp } from '../../src/app.js';
import type { RngFn } from '../../src/domain/dice/diceEngine.js';
import { InMemorySessionRepository } from '../../src/repositories/InMemorySessionRepository.js';

function createSequenceRng(sequence: number[]): RngFn {
  let idx = 0;
  return () => {
    const value = sequence[idx % sequence.length]!;
    idx += 1;
    return value;
  };
}

function connectSocket(baseUrl: string, token?: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      transports: ['websocket'],
      auth: token !== undefined ? { token } : {},
      reconnection: false,
    });

    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    const onError = (err: Error) => {
      cleanup();
      socket.disconnect();
      reject(err);
    };
    const cleanup = () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onError);
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onError);
  });
}

function waitForEvent<T>(
  socket: ClientSocket,
  eventName: string,
  predicate?: (payload: T) => boolean,
  timeoutMs = 2000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timeout aguardando evento "${eventName}"`));
    }, timeoutMs);

    const handler = (payload: T) => {
      if (!predicate || predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(payload);
      }
    };

    socket.on(eventName, handler);
  });
}

function emitWithAck<T>(
  socket: ClientSocket,
  eventName: string,
  payload: unknown,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout aguardando ack de "${eventName}"`));
    }, 2000);

    socket.emit(eventName, payload, (ack: T) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Real-time Socket.IO integration (Fog of Information & RBAC)', () => {
  let app: ScenePulseApp;
  let baseUrl: string;
  const openSockets: ClientSocket[] = [];

  beforeEach(async () => {
    // Deterministic RNG sequence for server-side dice rolls:
    // Narrative 3d6 -> [2, 6, 4] (faces: (2-0.5)/6, (6-0.5)/6, (4-0.5)/6)
    // Standard 2d20+3 -> [15, 10] (faces: (15-0.5)/20, (10-0.5)/20)
    const rng = createSequenceRng([
      1.5 / 6,
      5.5 / 6,
      3.5 / 6,
      14.5 / 20,
      9.5 / 20,
    ]);

    app = await buildApp({
      repository: new InMemorySessionRepository(),
      tokenSecret: 'socket-integration-test-secret-32-chars-min',
      frontendOrigin: 'http://localhost:3000',
      nodeEnv: 'test',
      rng,
    });

    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    while (openSockets.length > 0) {
      const socket = openSockets.pop();
      socket?.disconnect();
    }
    await app.close();
  });

  async function setupSessionWithTwoClients() {
    const demoRes = await app.inject({
      method: 'POST',
      url: '/api/sessions/demo',
    });
    const demo = demoRes.json();

    const joinRes = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/join`,
      payload: { nickname: 'Nadia' },
    });
    const playerJoined = joinRes.json();

    const gmSocket = await connectSocket(baseUrl, demo.gmToken);
    openSockets.push(gmSocket);

    const presencePromise = waitForEvent<{
      participants: Array<{ id: string; nickname: string; isOnline: boolean }>;
    }>(gmSocket, 'participants:updated', (payload) =>
      payload.participants.some((p) => p.nickname === 'Nadia' && p.isOnline),
    );

    const playerSocket = await connectSocket(baseUrl, playerJoined.token);
    openSockets.push(playerSocket);

    const presencePayload = await presencePromise;

    return {
      demo,
      playerJoined,
      gmSocket,
      playerSocket,
      presencePayload,
    };
  }

  it('rejects connections without a valid token', async () => {
    await expect(connectSocket(baseUrl)).rejects.toThrow(/UNAUTHORIZED/);
    await expect(connectSocket(baseUrl, 'invalid.token.value')).rejects.toThrow(
      /UNAUTHORIZED/,
    );
  });

  it('tracks online presence on connect and disconnect', async () => {
    const { gmSocket, playerSocket, presencePayload } =
      await setupSessionWithTwoClients();

    const gmEntry = presencePayload.participants.find((p) => p.nickname === 'Mestre');
    const playerEntry = presencePayload.participants.find(
      (p) => p.nickname === 'Nadia',
    );
    expect(gmEntry?.isOnline).toBe(true);
    expect(playerEntry?.isOnline).toBe(true);

    const offlinePromise = waitForEvent<{
      participants: Array<{ nickname: string; isOnline: boolean }>;
    }>(gmSocket, 'participants:updated', (payload) =>
      payload.participants.some((p) => p.nickname === 'Nadia' && !p.isOnline),
    );

    playerSocket.disconnect();
    const afterDisconnect = await offlinePromise;
    expect(
      afterDisconnect.participants.find((p) => p.nickname === 'Nadia')?.isOnline,
    ).toBe(false);
  });

  it('keeps hidden clocks and their tick events strictly invisible to players while delivering them to the GM', async () => {
    const { gmSocket, playerSocket } = await setupSessionWithTwoClients();

    const playerReceivedUnexpected: Array<{ event: string; payload: unknown }> = [];
    for (const evt of ['clock:created', 'clock:updated', 'clock:deleted', 'event:created']) {
      playerSocket.on(evt, (payload) => {
        playerReceivedUnexpected.push({ event: evt, payload });
      });
    }

    // 1. GM creates a HIDDEN clock
    const gmCreatedPromise = waitForEvent<{ clock: { id: string; title: string; visibility: string } }>(
      gmSocket,
      'clock:created',
    );
    const createAck = await emitWithAck<{
      ok: boolean;
      clock?: { id: string; title: string; visibility: string };
    }>(gmSocket, 'clock:create', {
      title: 'Conspiração Silenciosa',
      segments: 6,
      visibility: 'hidden',
    });

    expect(createAck.ok).toBe(true);
    expect(createAck.clock?.visibility).toBe('hidden');
    const gmCreated = await gmCreatedPromise;
    expect(gmCreated.clock.title).toBe('Conspiração Silenciosa');

    const hiddenClockId = createAck.clock!.id;

    // 2. GM ticks the HIDDEN clock (+1)
    const gmTickedPromise = waitForEvent<{
      clock: { id: string; filled: number };
      event: { visibility: string; type: string };
    }>(gmSocket, 'clock:updated');
    const gmEventPromise = waitForEvent<{ event: { visibility: string } }>(
      gmSocket,
      'event:created',
    );

    const tickAck = await emitWithAck<{
      ok: boolean;
      clock?: { filled: number };
      event?: { visibility: string };
    }>(gmSocket, 'clock:tick', {
      clockId: hiddenClockId,
      delta: 1,
    });

    expect(tickAck.ok).toBe(true);
    expect(tickAck.clock?.filled).toBe(1);
    expect(tickAck.event?.visibility).toBe('gm_only');

    const gmTicked = await gmTickedPromise;
    expect(gmTicked.clock.filled).toBe(1);
    expect((await gmEventPromise).event.visibility).toBe('gm_only');

    // Wait briefly to guarantee zero delayed broadcasts arrive at the player socket
    await delay(120);
    expect(playerReceivedUnexpected).toEqual([]);

    // 3. GM toggles visibility hidden -> public: player now sees it via session:updated
    const playerSessionReveal = waitForEvent<{
      state: { clocks: Array<{ id: string; title: string }> };
    }>(playerSocket, 'session:updated');
    const toggleToPublicAck = await emitWithAck<{
      ok: boolean;
      clock?: { visibility: string };
    }>(gmSocket, 'clock:toggleVisibility', { clockId: hiddenClockId });

    expect(toggleToPublicAck.ok).toBe(true);
    expect(toggleToPublicAck.clock?.visibility).toBe('public');
    const revealedState = await playerSessionReveal;
    expect(
      revealedState.state.clocks.some((c) => c.id === hiddenClockId),
    ).toBe(true);

    // 4. GM toggles visibility public -> hidden again: player state drops it
    const playerSessionHide = waitForEvent<{
      state: { clocks: Array<{ id: string }> };
    }>(playerSocket, 'session:updated');
    const toggleToHiddenAck = await emitWithAck<{ ok: boolean }>(
      gmSocket,
      'clock:toggleVisibility',
      { clockId: hiddenClockId },
    );
    expect(toggleToHiddenAck.ok).toBe(true);
    const hiddenAgainState = await playerSessionHide;
    expect(
      hiddenAgainState.state.clocks.some((c) => c.id === hiddenClockId),
    ).toBe(false);

    // 5. Deleting a hidden clock does not notify players
    playerReceivedUnexpected.length = 0;
    const deleteAck = await emitWithAck<{ ok: boolean; clockId?: string }>(
      gmSocket,
      'clock:delete',
      { clockId: hiddenClockId },
    );
    expect(deleteAck.ok).toBe(true);
    await delay(100);
    expect(playerReceivedUnexpected).toEqual([]);
  });

  it('broadcasts public clock updates, scene activations (without gmNotes for players), and mood changes to both clients', async () => {
    const { demo, gmSocket, playerSocket } = await setupSessionWithTwoClients();

    // 1. Public clock create + tick
    const playerClockCreated = waitForEvent<{ clock: { id: string; title: string } }>(
      playerSocket,
      'clock:created',
    );
    const createAck = await emitWithAck<{ ok: boolean; clock?: { id: string } }>(
      gmSocket,
      'clock:create',
      { title: 'Alarme Geral', segments: 4, visibility: 'public' },
    );
    expect(createAck.ok).toBe(true);
    expect((await playerClockCreated).clock.title).toBe('Alarme Geral');

    const clockId = createAck.clock!.id;
    const playerClockUpdated = waitForEvent<{ clock: { id: string; filled: number } }>(
      playerSocket,
      'clock:updated',
    );
    const gmClockUpdated = waitForEvent<{ clock: { id: string; filled: number } }>(
      gmSocket,
      'clock:updated',
    );

    const tickAck = await emitWithAck<{ ok: boolean; clock?: { filled: number } }>(
      gmSocket,
      'clock:tick',
      { clockId, delta: 1 },
    );
    expect(tickAck.ok).toBe(true);
    expect((await playerClockUpdated).clock.filled).toBe(1);
    expect((await gmClockUpdated).clock.filled).toBe(1);

    // 2. Scene activation updates mood and strips gmNotes ONLY on player broadcast
    const targetScene = demo.state.scenes[3]; // [alert] scene
    const gmSceneActivated = waitForEvent<{
      activeSceneId: string;
      currentMood: string;
      scene: Record<string, unknown>;
    }>(gmSocket, 'scene:activated');
    const playerSceneActivated = waitForEvent<{
      activeSceneId: string;
      currentMood: string;
      scene: Record<string, unknown>;
    }>(playerSocket, 'scene:activated');

    const activateAck = await emitWithAck<{ ok: boolean }>(
      gmSocket,
      'scene:activate',
      { sceneId: targetScene.id },
    );
    expect(activateAck.ok).toBe(true);

    const [gmActivated, playerActivated] = await Promise.all([
      gmSceneActivated,
      playerSceneActivated,
    ]);
    expect(gmActivated.activeSceneId).toBe(targetScene.id);
    expect(gmActivated.currentMood).toBe('alert');
    expect(typeof gmActivated.scene.gmNotes).toBe('string');

    expect(playerActivated.activeSceneId).toBe(targetScene.id);
    expect(playerActivated.currentMood).toBe('alert');
    expect('gmNotes' in playerActivated.scene).toBe(false);

    // 3. Direct mood change
    const playerMood = waitForEvent<{ currentMood: string }>(
      playerSocket,
      'mood:updated',
    );
    const gmMood = waitForEvent<{ currentMood: string }>(gmSocket, 'mood:updated');
    const moodAck = await emitWithAck<{ ok: boolean; currentMood?: string }>(
      gmSocket,
      'mood:set',
      { mood: 'escape' },
    );
    expect(moodAck.ok).toBe(true);
    expect((await playerMood).currentMood).toBe('escape');
    expect((await gmMood).currentMood).toBe('escape');
  });

  it('rejects player attempts to execute GM-only actions or secret rolls/notes', async () => {
    const { demo, playerSocket } = await setupSessionWithTwoClients();
    const publicClockId = demo.state.clocks.find(
      (c: { visibility: string }) => c.visibility === 'public',
    ).id;
    const sceneId = demo.state.scenes[1].id;

    const activateAck = await emitWithAck<{
      ok: boolean;
      error?: { code: string };
    }>(playerSocket, 'scene:activate', { sceneId });
    expect(activateAck.ok).toBe(false);
    expect(activateAck.error?.code).toBe('FORBIDDEN_GM_ONLY');

    const moodAck = await emitWithAck<{ ok: boolean; error?: { code: string } }>(
      playerSocket,
      'mood:set',
      { mood: 'alert' },
    );
    expect(moodAck.ok).toBe(false);
    expect(moodAck.error?.code).toBe('FORBIDDEN_GM_ONLY');

    const tickAck = await emitWithAck<{ ok: boolean; error?: { code: string } }>(
      playerSocket,
      'clock:tick',
      { clockId: publicClockId, delta: 1 },
    );
    expect(tickAck.ok).toBe(false);
    expect(tickAck.error?.code).toBe('FORBIDDEN_GM_ONLY');

    const createClockAck = await emitWithAck<{
      ok: boolean;
      error?: { code: string };
    }>(playerSocket, 'clock:create', {
      title: 'Tentativa Indevida',
      segments: 4,
      visibility: 'public',
    });
    expect(createClockAck.ok).toBe(false);
    expect(createClockAck.error?.code).toBe('FORBIDDEN_GM_ONLY');

    const secretRollAck = await emitWithAck<{
      ok: boolean;
      error?: { code: string };
    }>(playerSocket, 'dice:roll', {
      mode: 'narrative',
      poolSize: 2,
      position: 'risky',
      effect: 'standard',
      secret: true,
    });
    expect(secretRollAck.ok).toBe(false);
    expect(secretRollAck.error?.code).toBe('FORBIDDEN_SECRET_ROLL');

    const privateNoteAck = await emitWithAck<{
      ok: boolean;
      error?: { code: string };
    }>(playerSocket, 'note:add', {
      text: 'Nota secreta de jogador',
      visibility: 'gm_only',
    });
    expect(privateNoteAck.ok).toBe(false);
    expect(privateNoteAck.error?.code).toBe('FORBIDDEN_GM_NOTE');
  });

  it('computes player narrative dice rolls authoritatively on the server and broadcasts public rolls to both clients, while keeping GM secret rolls GM-only', async () => {
    const { gmSocket, playerSocket } = await setupSessionWithTwoClients();

    const gmRollPromise = waitForEvent<{
      mode: string;
      roll: { dice: number[]; selectedDie: number; outcome: string };
      event: { actorName: string; visibility: string; payload: { label?: string } };
    }>(gmSocket, 'dice:rolled');
    const playerRollPromise = waitForEvent<{
      mode: string;
      roll: { dice: number[]; selectedDie: number; outcome: string };
      event: { actorName: string; visibility: string };
    }>(playerSocket, 'dice:rolled');

    const playerRollAck = await emitWithAck<{
      ok: boolean;
      roll?: { dice: number[]; selectedDie: number; outcome: string };
    }>(playerSocket, 'dice:roll', {
      mode: 'narrative',
      poolSize: 3,
      position: 'risky',
      effect: 'standard',
      label: 'Desarmar painel do transmissor',
    });

    expect(playerRollAck.ok).toBe(true);
    expect(playerRollAck.roll).toMatchObject({
      dice: [2, 6, 4],
      selectedDie: 6,
      outcome: 'full_success',
    });

    const [gmRoll, playerRoll] = await Promise.all([
      gmRollPromise,
      playerRollPromise,
    ]);
    expect(gmRoll.roll.dice).toEqual([2, 6, 4]);
    expect(gmRoll.roll.outcome).toBe('full_success');
    expect(gmRoll.event.actorName).toBe('Nadia');
    expect(gmRoll.event.payload.label).toBe('Desarmar painel do transmissor');
    expect(playerRoll.roll.dice).toEqual([2, 6, 4]);

    // GM secret standard roll must NOT reach player
    const playerSecretLeaks: unknown[] = [];
    playerSocket.on('dice:rolled', (payload) => playerSecretLeaks.push(payload));
    playerSocket.on('event:created', (payload) => playerSecretLeaks.push(payload));

    const gmSecretRollPromise = waitForEvent<{
      roll: { rolls: number[]; total: number };
      event: { visibility: string };
    }>(gmSocket, 'dice:rolled');

    const gmSecretAck = await emitWithAck<{
      ok: boolean;
      roll?: { rolls: number[]; total: number };
    }>(gmSocket, 'dice:roll', {
      mode: 'standard',
      expression: '2d20+3',
      label: 'Teste oculto de percepção da patrulha',
      secret: true,
    });

    expect(gmSecretAck.ok).toBe(true);
    expect(gmSecretAck.roll).toMatchObject({
      rolls: [15, 10],
      total: 28,
    });

    const gmSecretReceived = await gmSecretRollPromise;
    expect(gmSecretReceived.roll.total).toBe(28);
    expect(gmSecretReceived.event.visibility).toBe('gm_only');

    await delay(120);
    expect(playerSecretLeaks).toEqual([]);
  });

  it('broadcasts public notes to everyone, gm_only notes only to the GM, and filtered session:updated on HTTP import-markdown', async () => {
    const { demo, gmSocket, playerSocket } = await setupSessionWithTwoClients();

    // 1. Player adds public note -> both GM and Player receive event:created
    const gmNotePromise = waitForEvent<{
      event: { actorName: string; type: string; visibility: string; payload: { message: string } };
    }>(gmSocket, 'event:created');
    const playerNotePromise = waitForEvent<{
      event: { actorName: string; type: string; visibility: string; payload: { message: string } };
    }>(playerSocket, 'event:created');

    const publicNoteAck = await emitWithAck<{ ok: boolean }>(
      playerSocket,
      'note:add',
      { text: 'Encontrei a planta do subsolo no terminal.' },
    );
    expect(publicNoteAck.ok).toBe(true);

    const [gmNote, playerNote] = await Promise.all([gmNotePromise, playerNotePromise]);
    expect(gmNote.event.type).toBe('system_note');
    expect(gmNote.event.actorName).toBe('Nadia');
    expect(gmNote.event.payload.message).toBe('Encontrei a planta do subsolo no terminal.');
    expect(playerNote.event.payload.message).toBe('Encontrei a planta do subsolo no terminal.');

    // 2. GM adds gm_only note -> ONLY GM receives event:created
    const playerPrivateLeaks: unknown[] = [];
    playerSocket.on('event:created', (payload) => playerPrivateLeaks.push(payload));

    const gmPrivateNotePromise = waitForEvent<{
      event: { visibility: string; payload: { message: string } };
    }>(gmSocket, 'event:created');

    const gmNoteAck = await emitWithAck<{ ok: boolean }>(gmSocket, 'note:add', {
      text: 'NOTA_SECRETA_MESTRE: Reforços chegam em 2 turnos.',
      visibility: 'gm_only',
    });
    expect(gmNoteAck.ok).toBe(true);
    const gmPrivateNote = await gmPrivateNotePromise;
    expect(gmPrivateNote.event.visibility).toBe('gm_only');
    expect(gmPrivateNote.event.payload.message).toContain('NOTA_SECRETA_MESTRE');

    await delay(100);
    expect(playerPrivateLeaks).toEqual([]);

    // 3. HTTP POST /import-markdown broadcasts filtered session:updated to both rooms
    const gmUpdatedPromise = waitForEvent<{
      state: {
        scenes: Array<{ title: string; gmNotes?: string }>;
        clocks: Array<{ title: string; visibility: string }>;
      };
    }>(gmSocket, 'session:updated');
    const playerUpdatedPromise = waitForEvent<{
      state: {
        scenes: Array<Record<string, unknown>>;
        clocks: Array<{ title: string; visibility: string }>;
      };
    }>(playerSocket, 'session:updated');

    const importRes = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/import-markdown`,
      headers: { authorization: `Bearer ${demo.gmToken}` },
      payload: {
        markdown: `## Cenas
- [alert] Subestação de Energia | notas: SEGREDO_IMPORTACAO_LIVE

## Relógios
- [4] Disjuntor Auxiliar (public)
- [6] Armadilha do Sindicato (oculto)
`,
      },
    });
    expect(importRes.statusCode).toBe(200);

    const [gmUpdated, playerUpdated] = await Promise.all([
      gmUpdatedPromise,
      playerUpdatedPromise,
    ]);

    expect(
      gmUpdated.state.scenes.some(
        (s) => s.title === 'Subestação de Energia' && s.gmNotes === 'SEGREDO_IMPORTACAO_LIVE',
      ),
    ).toBe(true);
    expect(
      gmUpdated.state.clocks.some(
        (c) => c.title === 'Armadilha do Sindicato' && c.visibility === 'hidden',
      ),
    ).toBe(true);

    expect(
      playerUpdated.state.scenes.some((s) => s.title === 'Subestação de Energia'),
    ).toBe(true);
    for (const scene of playerUpdated.state.scenes) {
      expect('gmNotes' in scene).toBe(false);
    }
    expect(
      playerUpdated.state.clocks.some((c) => c.title === 'Disjuntor Auxiliar'),
    ).toBe(true);
    expect(
      playerUpdated.state.clocks.some((c) => c.title === 'Armadilha do Sindicato'),
    ).toBe(false);
  });
});
