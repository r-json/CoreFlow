import http from 'node:http';
import * as healthRoute from '../health.js';
import * as googleStartRoute from '../auth/google/start.js';
import * as googleCallbackRoute from '../auth/google/callback.js';
import * as varialAuthRoute from '../auth/varial.js';
import * as sessionRoute from '../auth/session.js';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as draftsRoute from '../drafts/index.js';
import * as adminRoute from '../admin/[resource].js';

type HandlerModule = Partial<Record<'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT', (req: Request) => Promise<Response>>>;

const ROUTES: Record<string, HandlerModule> = {
  '/api/health': healthRoute,
  '/api/auth/google/start': googleStartRoute,
  '/api/auth/google/callback': googleCallbackRoute,
  '/api/auth/varial': varialAuthRoute,
  '/api/auth/session': sessionRoute,
  '/api/account': accountRoute,
  '/api/account/wallet': walletRoute,
  '/api/drafts': draftsRoute,
};

async function readBody(req: http.IncomingMessage): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

const port = Number.parseInt(process.env.API_PORT ?? '8787', 10);

const server = http.createServer(async (req, res) => {
  try {
    const rawUrl = req.url ?? '/';
    const parsed = new URL(rawUrl, `http://127.0.0.1:${port}`);
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    const mod: HandlerModule | undefined = pathname.startsWith('/api/admin/') ? adminRoute : ROUTES[pathname];
    const method = (req.method ?? 'GET').toUpperCase() as keyof HandlerModule;

    if (!mod || !mod[method]) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: { code: 'NOT_FOUND', message: `No handler for ${method} ${pathname}` } }));
      return;
    }

    const bodyBuf = await readBody(req);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else if (v !== undefined) {
        headers.set(k, v);
      }
    }

    const webReq = new Request(parsed.toString(), {
      method,
      headers,
      body: bodyBuf && bodyBuf.length > 0 ? new Uint8Array(bodyBuf) : undefined,
    });

    const webRes = await mod[method]!(webReq);

    const outHeaders: Record<string, string | string[]> = {};
    const setCookies: string[] = [];
    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        setCookies.push(value);
      } else {
        outHeaders[key] = value;
      }
    });
    if (setCookies.length > 0) {
      outHeaders['set-cookie'] = setCookies;
    }

    const resBuf = Buffer.from(await webRes.arrayBuffer());
    res.writeHead(webRes.status, outHeaders);
    res.end(resBuf);
  } catch (err) {
    console.error('Local API bridge error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: { code: 'INTERNAL_ERROR', message: 'Local API error' } }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`CoreFlow local onboarding API listening on http://127.0.0.1:${port}`);
});
