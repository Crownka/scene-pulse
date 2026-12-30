import 'dotenv/config';
import { buildApp } from './app.js';

const DEFAULT_PORT = 3333;
const DEFAULT_HOST = '0.0.0.0';

async function startServer(): Promise<void> {
  const portRaw = Number(process.env.PORT ?? DEFAULT_PORT);
  const port =
    Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65_535
      ? portRaw
      : DEFAULT_PORT;
  const host = (process.env.HOST ?? DEFAULT_HOST).trim() || DEFAULT_HOST;

  const app = await buildApp({
    logger: true,
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'Encerrando servidor Scene Pulse...');
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      app.log.error(error, 'Erro durante encerramento do servidor');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ port, host });
  app.log.info(
    { port, host, storage: app.storageMode },
    `Scene Pulse API + Socket.IO em execução (${app.storageMode})`,
  );
}

startServer().catch((error) => {
  console.error('Falha ao iniciar servidor Scene Pulse:', error);
  process.exit(1);
});
