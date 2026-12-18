// Local harness: runs the Vercel serverless API routes (api/**) + serves dist/ with SPA fallback.
// Usage: node scripts/local-server.mjs [apiPort] [webPort]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function loadEnv(file = '.env') {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

export async function startLocalApi(port = 3999) {
  loadEnv();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  }
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (obj) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(obj));
      return res;
    };
    res.setHeader('Access-Control-Allow-Origin', '*');

    const pathname = url.pathname;
    if (!pathname.startsWith('/api/')) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }
    const filePath = path.join(process.cwd(), `${pathname.replace(/^\/api\//, 'api/')}.js`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'ROUTE_NOT_FOUND', path: pathname });
      return;
    }
    req.query = Object.fromEntries(url.searchParams.entries());
    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('application/json')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        req.body = raw ? JSON.parse(raw) : {};
      } catch {
        req.body = {};
      }
    }
    try {
      const mod = await import(pathToFileURL(filePath).href);
      await mod.default(req, res);
    } catch (err) {
      console.error('[harness] handler error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'HARNESS_ERROR', message: err.message });
    }
  });
  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export async function startStaticServer(port = 4173, apiPort = 3999) {
  const dist = path.join(process.cwd(), 'dist');
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname.startsWith('/api/')) {
      const proxyReq = http.request(
        { hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: req.headers },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );
      proxyReq.on('error', () => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'API_PROXY_ERROR' }));
      });
      req.pipe(proxyReq);
      return;
    }
    let filePath = path.join(dist, decodeURIComponent(url.pathname));
    if (!filePath.startsWith(dist) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(dist, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apiPort = Number(process.argv[2] || 3999);
  const webPort = Number(process.argv[3] || 4173);
  await startLocalApi(apiPort);
  await startStaticServer(webPort, apiPort);
  console.log(`Local API on :${apiPort}, web on :${webPort}`);
}
