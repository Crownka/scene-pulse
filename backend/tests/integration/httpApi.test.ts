import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildApp,
  parseAllowedOrigins,
  type ScenePulseApp,
} from '../../src/app.js';
import { InMemorySessionRepository } from '../../src/repositories/InMemorySessionRepository.js';

describe('HTTP REST API integration (Fastify)', () => {
  let app: ScenePulseApp;

  beforeEach(async () => {
    app = await buildApp({
      repository: new InMemorySessionRepository(),
      tokenSecret: 'integration-test-secret-with-32-plus-chars',
      frontendOrigin: 'http://localhost:3000, https://scene-pulse.vercel.app/',
      nodeEnv: 'test',
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns API health, active storage mode, and enforces comma-separated multi-origin CORS for Fastify and Socket.IO', async () => {
    expect(
      parseAllowedOrigins('http://localhost:3000, https://scene-pulse.vercel.app/'),
    ).toEqual(['http://localhost:3000', 'https://scene-pulse.vercel.app']);

    // Verify shared multi-origin CORS config (applied to both Fastify & Socket.IO)
    expect(app.allowedOrigins).toEqual([
      'http://localhost:3000',
      'https://scene-pulse.vercel.app',
    ]);
    expect(app.io.engine.opts.cors).toMatchObject({
      origin: ['http://localhost:3000', 'https://scene-pulse.vercel.app'],
    });

    const resLocal = await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        origin: 'http://localhost:3000',
      },
    });
    expect(resLocal.statusCode).toBe(200);
    expect(resLocal.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );

    const resProd = await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        origin: 'https://scene-pulse.vercel.app',
      },
    });
    expect(resProd.statusCode).toBe(200);
    expect(resProd.headers['access-control-allow-origin']).toBe(
      'https://scene-pulse.vercel.app',
    );

    const resBlocked = await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        origin: 'https://untrusted.example.com',
      },
    });
    expect(resBlocked.statusCode).toBe(200);
    expect(resBlocked.headers['access-control-allow-origin']).toBeUndefined();

    const body = resLocal.json();
    expect(body).toMatchObject({
      status: 'ok',
      storage: 'memory',
    });
    expect(typeof body.timestamp).toBe('string');
  });

  it('creates a session with initial Markdown, returns gmSecret once, and validates bad payloads', async () => {
    const invalidRes = await app.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        gmNickname: 'Mestre',
      },
    });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().error.code).toBe('VALIDATION_ERROR');

    const markdown = `---
title: Golpe no Cais
system: Blades in the Dark
---

## Cenas
- [prep] Taverna da Neblina | notas: Segredo do informante
- [invalido] Cena Malformada

## Relógios
- [6] Arrombar Cofre (public)
- [4] Emboscada dos Casacas Azuis (oculto)
`;

    const res = await app.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        gmNickname: 'Mestre Kael',
        markdown,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();

    expect(body.session.title).toBe('Golpe no Cais');
    expect(body.session.systemName).toBe('Blades in the Dark');
    expect(body.session.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect('gmSecretHash' in body.session).toBe(false);
    expect(typeof body.gmSecret).toBe('string');
    expect(body.gmSecret.length).toBeGreaterThanOrEqual(24);
    expect(typeof body.token).toBe('string');
    expect(body.warnings).toHaveLength(1);
    expect(body.warnings[0].code).toBe('INVALID_SCENE_MOOD');
    expect(body.state.scenes).toHaveLength(1);
    expect(body.state.clocks).toHaveLength(2);
  });

  it('creates a preloaded demo session via POST /api/sessions/demo and enforces role separation on join and GET', async () => {
    const demoRes = await app.inject({
      method: 'POST',
      url: '/api/sessions/demo',
    });

    expect(demoRes.statusCode).toBe(201);
    const demo = demoRes.json();

    expect(demo.session.title).toBe('Operação Corte de Sinal');
    expect(demo.playerInviteCode).toBe(demo.session.inviteCode);
    expect(typeof demo.gmSecret).toBe('string');
    expect(typeof demo.gmToken).toBe('string');
    expect(demo.warnings).toEqual([]);
    expect(demo.state.scenes).toHaveLength(5);
    expect(demo.state.clocks).toHaveLength(5);

    // Reject join with invalid gmSecret
    const badGmJoin = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/join`,
      payload: {
        nickname: 'Impostor',
        gmSecret: 'segredo-errado',
      },
    });
    expect(badGmJoin.statusCode).toBe(401);
    expect(badGmJoin.json().error.code).toBe('INVALID_GM_SECRET');

    // Join unknown inviteCode -> 404
    const notFoundJoin = await app.inject({
      method: 'POST',
      url: '/api/sessions/ZZZZZZ/join',
      payload: { nickname: 'Nadia' },
    });
    expect(notFoundJoin.statusCode).toBe(404);

    // Join as valid co-GM with gmSecret
    const gmJoin = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/join`,
      payload: {
        nickname: 'Co-Mestre',
        gmSecret: demo.gmSecret,
      },
    });
    expect(gmJoin.statusCode).toBe(200);
    const gmJoined = gmJoin.json();
    expect(gmJoined.participant.role).toBe('gm');
    expect(gmJoined.state.clocks).toHaveLength(5);
    expect(gmJoined.state.scenes[0].gmNotes).toContain('Mara Lin');
    expect('gmSecretHash' in gmJoined.state.session).toBe(false);

    // Join as Player (no gmSecret)
    const playerJoin = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/join`,
      payload: {
        nickname: 'Nadia',
      },
    });
    expect(playerJoin.statusCode).toBe(200);
    const playerJoined = playerJoin.json();
    expect(playerJoined.participant.role).toBe('player');

    // Fog of Information check on join response
    expect(playerJoined.state.clocks).toHaveLength(3);
    expect(
      playerJoined.state.clocks.every(
        (clock: { visibility: string }) => clock.visibility === 'public',
      ),
    ).toBe(true);
    for (const scene of playerJoined.state.scenes) {
      expect('gmNotes' in scene).toBe(false);
    }
    const playerJoinSerialized = JSON.stringify(playerJoined.state);
    expect(playerJoinSerialized).not.toContain('Mara Lin');
    expect(playerJoinSerialized).not.toContain('Traição do Contato');
    expect(playerJoinSerialized).not.toContain('gmSecretHash');

    // GET /api/sessions/:inviteCode requires Bearer auth
    const unauthGet = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}`,
    });
    expect(unauthGet.statusCode).toBe(401);

    // GET as Player filters private data
    const playerGet = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}`,
      headers: {
        authorization: `Bearer ${playerJoined.token}`,
      },
    });
    expect(playerGet.statusCode).toBe(200);
    const playerSnapshot = playerGet.json();
    expect(playerSnapshot.clocks).toHaveLength(3);
    expect(JSON.stringify(playerSnapshot)).not.toContain('gmNotes');
    expect(JSON.stringify(playerSnapshot)).not.toContain('Contra-Inteligência');

    // GET as GM includes hidden clocks and gmNotes, never gmSecretHash
    const gmGet = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}`,
      headers: {
        authorization: `Bearer ${demo.gmToken}`,
      },
    });
    expect(gmGet.statusCode).toBe(200);
    const gmSnapshot = gmGet.json();
    expect(gmSnapshot.clocks).toHaveLength(5);
    expect(gmSnapshot.scenes[0].gmNotes).toContain('Mara Lin');
    expect('gmSecretHash' in gmSnapshot.session).toBe(false);
  });

  it('blocks players with 403 on import-markdown and private export-markdown, while allowing GM operations', async () => {
    const demoRes = await app.inject({
      method: 'POST',
      url: '/api/sessions/demo',
    });
    const demo = demoRes.json();

    const playerJoinRes = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/join`,
      payload: { nickname: 'Vex' },
    });
    const playerToken: string = playerJoinRes.json().token;

    // Player CANNOT import markdown -> 403
    const playerImportRes = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/import-markdown`,
      headers: { authorization: `Bearer ${playerToken}` },
      payload: {
        markdown: '## Cenas\n- [alert] Invasão Extra\n',
      },
    });
    expect(playerImportRes.statusCode).toBe(403);
    expect(playerImportRes.json().error.code).toBe('FORBIDDEN_GM_ONLY');

    // GM CAN import additional scenes and clocks
    const gmImportRes = await app.inject({
      method: 'POST',
      url: `/api/sessions/${demo.playerInviteCode}/import-markdown`,
      headers: { authorization: `Bearer ${demo.gmToken}` },
      payload: {
        markdown: `---
title: Ato 2
system: Forged in the Dark
---

## Cenas
- [escape] Ponte Levadiça em Chamas | notas: SEGREDO_ATO_2

## Relógios
- [4] Reforços da Ponte (oculto)
- [6] Atravessar o Bloqueio (public)
`,
      },
    });
    expect(gmImportRes.statusCode).toBe(200);
    const imported = gmImportRes.json();
    expect(imported.warnings).toEqual([]);
    expect(imported.state.scenes).toHaveLength(6);
    expect(imported.state.clocks).toHaveLength(7);

    // Player CANNOT export private markdown -> 403 explicit
    const playerPrivateExport = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}/export-markdown?includePrivate=true`,
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(playerPrivateExport.statusCode).toBe(403);
    expect(playerPrivateExport.json().error.code).toBe('FORBIDDEN_PRIVATE_EXPORT');

    // Player CAN export public markdown with zero hidden leakage
    const playerPublicExport = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}/export-markdown`,
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(playerPublicExport.statusCode).toBe(200);
    expect(playerPublicExport.headers['content-type']).toContain('text/markdown');
    expect(playerPublicExport.body).toContain('Ponte Levadiça em Chamas');
    expect(playerPublicExport.body).toContain('Atravessar o Bloqueio');
    expect(playerPublicExport.body).not.toContain('SEGREDO_ATO_2');
    expect(playerPublicExport.body).not.toContain('Reforços da Ponte');
    expect(playerPublicExport.body).not.toContain('Mara Lin');

    // GM CAN export private markdown including GM notes and hidden clocks (never gmSecretHash)
    const gmPrivateExport = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demo.playerInviteCode}/export-markdown?includePrivate=true`,
      headers: { authorization: `Bearer ${demo.gmToken}` },
    });
    expect(gmPrivateExport.statusCode).toBe(200);
    expect(gmPrivateExport.body).toContain('SEGREDO_ATO_2');
    expect(gmPrivateExport.body).toContain('Reforços da Ponte');
    expect(gmPrivateExport.body).toContain('Mara Lin');
    expect(gmPrivateExport.body).not.toContain('gmSecretHash');
  });

  it('prevents cross-session token reuse with 403', async () => {
    const demoA = (
      await app.inject({ method: 'POST', url: '/api/sessions/demo' })
    ).json();
    const demoB = (
      await app.inject({ method: 'POST', url: '/api/sessions/demo' })
    ).json();

    const crossSessionRes = await app.inject({
      method: 'GET',
      url: `/api/sessions/${demoB.playerInviteCode}`,
      headers: { authorization: `Bearer ${demoA.gmToken}` },
    });

    expect(crossSessionRes.statusCode).toBe(403);
    expect(crossSessionRes.json().error.code).toBe('FORBIDDEN_SESSION_MISMATCH');
  });
});
