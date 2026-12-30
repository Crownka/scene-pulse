import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { DiceEngineError } from '../domain/dice/diceEngine.js';
import { MarkdownInputError } from '../domain/markdown/parseCampaignMarkdown.js';
import { AppError } from '../services/errors.js';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dados de entrada inválidos.',
          details: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
    }

    if (error instanceof MarkdownInputError || error instanceof DiceEngineError) {
      return reply.status(400).send({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    const fastifyError = error as FastifyError;
    if (
      typeof fastifyError.statusCode === 'number' &&
      fastifyError.statusCode >= 400 &&
      fastifyError.statusCode < 500
    ) {
      return reply.status(fastifyError.statusCode).send({
        error: {
          code: fastifyError.code ?? 'BAD_REQUEST',
          message: fastifyError.message || 'Requisição inválida.',
        },
      });
    }

    request.log.error(error, 'Erro inesperado ao processar requisição HTTP');
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Erro interno do servidor.',
      },
    });
  });
}
