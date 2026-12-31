import cors from '@fastify/cors';
import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import { Server as SocketIOServer } from 'socket.io';
import { createDatabaseClient, type DatabaseClient } from './db/index.js';
import type { RngFn } from './domain/dice/diceEngine.js';
import { registerErrorHandler, registerHttpRoutes } from './http/index.js';
import {
  attachRealtimeServer,
  type SessionRealtimeHub,
} from './realtime/socketServer.js';
import {
  InMemorySessionRepository,
  PostgresSessionRepository,
  type SessionRepository,
  type StorageMode,
} from './repositories/index.js';
import { createTokenService, type TokenService } from './security/index.js';
import { SessionService } from './services/SessionService.js';

export interface BuildAppOptions {
  repository?: SessionRepository;
  databaseUrl?: string;
  tokenSecret?: string;
  nodeEnv?: string;
  frontendOrigin?: string;
  logger?: FastifyServerOptions['logger'];
  rng?: RngFn;
  demoMarkdownLoader?: () => Promise<string>;
}

export interface ScenePulseApp extends FastifyInstance {
  readonly io: SocketIOServer;
  readonly repository: SessionRepository;
  readonly sessionService: SessionService;
  readonly tokenService: TokenService;
  readonly realtimeHub: SessionRealtimeHub;
  readonly storageMode: StorageMode;
  readonly allowedOrigins: string | string[];
}

export function parseAllowedOrigins(rawOrigin?: string): string | string[] {
  const value = (rawOrigin ?? process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000').trim();
  if (value.length === 0) {
    return 'http://localhost:3000';
  }
  const origins = value
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter((entry) => entry.length > 0);

  if (origins.length === 0) {
    return 'http://localhost:3000';
  }
  return origins.length === 1 ? origins[0]! : origins;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<ScenePulseApp> {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const app = Fastify({
    logger: options.logger ?? false,
  });

  const allowedOrigins = parseAllowedOrigins(options.frontendOrigin);
  await app.register(cors, {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  let ownedDbClient: DatabaseClient | null = null;
  let repository: SessionRepository;

  if (options.repository) {
    repository = options.repository;
  } else {
    const databaseUrl = (options.databaseUrl ?? process.env.DATABASE_URL ?? '').trim();
    if (databaseUrl.length > 0) {
      ownedDbClient = createDatabaseClient({ connectionString: databaseUrl });
      repository = new PostgresSessionRepository(ownedDbClient.db);
    } else {
      if (nodeEnv === 'production') {
        throw new Error(
          'DATABASE_URL é obrigatória em produção (NODE_ENV=production).',
        );
      }
      repository = new InMemorySessionRepository();
      app.log.warn(
        'DATABASE_URL não definida — iniciando Scene Pulse em modo memória (InMemorySessionRepository). Dados serão perdidos ao reiniciar o servidor.',
      );
    }
  }

  const tokenService = createTokenService({
    secret: options.tokenSecret,
    nodeEnv,
  });

  if (tokenService.usesFallbackSecret) {
    app.log.warn(
      'SESSION_TOKEN_SECRET não definida — usando segredo de fallback exclusivo para desenvolvimento/teste.',
    );
  }

  const sessionService = new SessionService(repository, tokenService, {
    rng: options.rng,
    demoMarkdownLoader: options.demoMarkdownLoader,
  });

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  const realtimeHub = attachRealtimeServer(
    io,
    sessionService,
    tokenService,
    repository,
  );

  registerErrorHandler(app);
  registerHttpRoutes(app, {
    repository,
    sessionService,
    tokenService,
    realtimeHub,
  });

  app.addHook('onClose', async () => {
    io.disconnectSockets(true);
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    if (ownedDbClient) {
      await ownedDbClient.pool.end();
      ownedDbClient = null;
    }
  });

  const decorated = app as unknown as ScenePulseApp;
  Object.defineProperties(decorated, {
    io: { value: io, enumerable: true },
    repository: { value: repository, enumerable: true },
    sessionService: { value: sessionService, enumerable: true },
    tokenService: { value: tokenService, enumerable: true },
    realtimeHub: { value: realtimeHub, enumerable: true },
    storageMode: { value: repository.storageMode, enumerable: true },
    allowedOrigins: { value: allowedOrigins, enumerable: true },
  });

  return decorated;
}
