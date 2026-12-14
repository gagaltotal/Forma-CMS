import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Error yang dihadapi peramban (navigasi langsung) ditampilkan sebagai halaman HTML yang rapi,
 * sedangkan API/GraphQL (dan klien non-HTML) tetap menerima JSON sesuai kontrak REST:
 *   { "error": { "code": "not_found", "message": "Not found" } }
 */

export interface ErrorPayload {
  status: number;
  code: string;
  message: string;
  issues?: unknown;
  requestId?: string;
}

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

/** Judul ramah untuk halaman error (status yang tidak dikenal memakai judul generik). */
const TITLES: Record<number, string> = {
  400: 'Bad request',
  401: 'Sign in required',
  403: 'Access denied',
  404: 'Page not found',
  405: 'Method not allowed',
  406: 'Not acceptable',
  409: 'Conflict',
  410: 'Gone',
  413: 'Payload too large',
  415: 'Unsupported media type',
  422: 'Unprocessable content',
  429: 'Too many requests',
  500: 'Something went wrong',
  502: 'Bad gateway',
  503: 'Service unavailable',
  504: 'Gateway timeout',
};

/** Pesan bawaan bila pesan asli kosong atau berpotensi membocorkan detail internal. */
const FALLBACK_MESSAGE: Record<number, string> = {
  401: 'You need to sign in to view this page.',
  403: 'You do not have permission to view this page.',
  404: 'The page you are looking for does not exist or has been moved.',
  429: 'Too many requests. Please wait a moment and try again.',
};

const titleFor = (status: number): string => TITLES[status] ?? (status >= 500 ? 'Something went wrong' : 'Request failed');

const messageFor = (status: number, message: string): string => {
  if (status >= 500) return FALLBACK_MESSAGE[status] ?? 'An unexpected error occurred on the server. Please try again later.';
  return message.trim() || FALLBACK_MESSAGE[status] || 'The request could not be completed.';
};

/** True bila klien mengharapkan JSON: endpoint API/GraphQL atau tanpa preferensi `text/html` (mis. fetch/XHR). */
export function wantsJson(req: FastifyRequest): boolean {
  const path = (req.url.split('?')[0] ?? '').toLowerCase();
  if (path === '/api' || path.startsWith('/api/') || path === '/graphql') return true;
  const accept = String(req.headers.accept ?? '');
  return !accept.includes('text/html');
}

/** Halaman error HTML mandiri (CSS dari /admin/landing.css; CSP melarang gaya inline). */
function renderErrorPage(payload: ErrorPayload): string {
  const { status, message } = payload;
  const title = titleFor(status);
  const text = messageFor(status, message);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <meta name="robots" content="noindex" />
    <title>${status} · ${escapeHtml(title)} · Forma</title>
    <link rel="stylesheet" href="/admin/landing.css" />
  </head>
  <body class="error-body">
    <main class="error-page">
      <section class="error-card" role="alert" aria-labelledby="error-title">
        <span class="error-mark" aria-hidden="true"></span>
        <p class="error-code">${status}</p>
        <h1 id="error-title" class="error-title">${escapeHtml(title)}</h1>
        <p class="error-text">${escapeHtml(text)}</p>
        <div class="error-actions">
          <a class="error-btn primary" href="/">Go to homepage</a>
          <a class="error-btn" href="/admin/">Open CMS</a>
        </div>
      </section>
    </main>
  </body>
</html>`;
}

/**
 * Kirim error sesuai negosiasi konten: JSON (kontrak REST) untuk API/klien non-HTML,
 * atau halaman HTML untuk navigasi peramban.
 */
export function sendError(req: FastifyRequest, reply: FastifyReply, payload: ErrorPayload): FastifyReply {
  if (wantsJson(req)) {
    const error: Record<string, unknown> = { code: payload.code, message: payload.message };
    if (payload.issues) error.issues = payload.issues;
    if (payload.requestId) error.requestId = payload.requestId;
    return reply.code(payload.status).send({ error });
  }
  return reply.code(payload.status).type('text/html; charset=utf-8').send(renderErrorPage(payload));
}
