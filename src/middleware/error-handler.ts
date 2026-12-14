import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { HttpError } from '../utils/errors.js';
import { sendError } from './error-page.js';

/**
 * Error terpusat: tidak ada stack trace / SQL yang bocor. Hanya HttpError & error klien 4xx Fastify yang dikirim apa adanya.
 * Endpoint API/GraphQL tetap mengirim JSON (kontrak REST); navigasi peramban menerima halaman error HTML.
 */
export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof HttpError) {
      return sendError(req, reply, { status: err.status, code: err.code, message: err.message, issues: err.issues });
    }
    if (err instanceof ZodError) {
      return sendError(req, reply, {
        status: 400,
        code: 'validation_error',
        message: 'Validation failed',
        issues: err.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    const status = Number(err?.statusCode);
    if (status >= 400 && status < 500) {
      return sendError(req, reply, { status, code: String(err.code ?? 'bad_request').toLowerCase(), message: err.message });
    }
    req.log.error({ err }, 'unhandled error');
    return sendError(req, reply, { status: 500, code: 'internal_error', message: 'Internal server error', requestId: req.id });
  });

  app.setNotFoundHandler((req, reply) => sendError(req, reply, { status: 404, code: 'not_found', message: 'Not found' }));
}
