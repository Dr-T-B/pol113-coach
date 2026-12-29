// A stand-in for the live services, for tests and local work: the built app, /api/content, sign-in and the database.
// The database is a real Postgres in memory running the real migration, so the privacy rules are the real ones.
//   node tools/local-server.mjs [folder] [port]
// Local test accounts only. They exist nowhere else.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { makeDatabase, as, HER, PARENT, STRANGER } from '../tests/db/database.ts';

const root = path.resolve(import.meta.dirname, '..', process.argv[2] ?? 'dist-test');
const port = Number(process.argv[3] ?? 4310), origin = `http://localhost:${port}`;
process.env.VITE_SUPABASE_URL = `${origin}/sb`;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-test-key';
const { GET: content } = await import('../api/content.ts');
// The same security headers as the live site, with this server's address in place of Supabase's.
const live = Object.fromEntries(JSON.parse(await readFile(path.resolve(import.meta.dirname, '../vercel.json'), 'utf8')).headers.find(h => h.source === '/(.*)').headers.map(h => [h.key.toLowerCase(), h.value]));
live['content-security-policy'] = live['content-security-policy'].replace(/https:\/\/[\w*.-]+\.supabase\.co/, origin);
let db = await makeDatabase();
const people = { 'her@example.com': HER, 'parent@example.com': PARENT, 'stranger@example.com': STRANGER };
const PASSWORD = 'local-test-only';
const tokens = new Map(), refresh = new Map();
let tokenLife = 3600, down = false, cut = false, cuts = 0, release = 0;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = id => {
  const now = Math.floor(Date.now() / 1000), exp = now + tokenLife;
  const access_token = `${b64({ alg: 'none' })}.${b64({ sub: id, exp, iat: now, role: 'authenticated', jti: randomUUID() })}.x`, refresh_token = randomUUID();
  tokens.set(access_token, { id, exp }); refresh.set(refresh_token, id);
  const email = Object.keys(people).find(e => people[e] === id);
  return { access_token, refresh_token, token_type: 'bearer', expires_in: tokenLife, expires_at: exp, user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
};
const who = req => { const t = tokens.get((req.headers.authorization ?? '').replace('Bearer ', '')); return t && t.exp > Date.now() / 1000 ? t.id : null; };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, origin), p = url.pathname;
  const chunks = []; for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString();
  const send = (status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  try {
    if (req.method === 'OPTIONS') return send(204);
    if (p === '/__reset') { db = await makeDatabase(); down = false; cut = false; cuts = 0; tokenLife = Number(url.searchParams.get('life') ?? 3600); return send(200, { ok: true }); }
    if (p === '/__down') { down = url.searchParams.get('on') === '1'; return send(200, { down }); }
    // Drops every connection, as if there were no network at all.
    if (p === '/__cut') { cut = url.searchParams.get('on') === '1'; return send(200, { cut }); }
    if (cut && !p.startsWith('/__')) { cuts++; return req.socket.destroy(); }
    if (p === '/__cuts') return send(200, { cuts });
    if (down && (p.startsWith('/sb/') || p.startsWith('/api/'))) return send(503, { message: 'down' });
    if (p === '/__expire') { for (const t of tokens.values()) t.exp = 0; return send(200, { ok: true }); }
    // Makes the offline worker look like a newer version, as a real release would.
    if (p === '/__release') { release++; return send(200, { release }); }
    if (p === '/__rows') return send(200, (await db.query('select user_id, kind, id, data, updated_at from public.records order by kind, id')).rows);
    if (p === '/api/content') {
      const r = await content(new Request(origin + req.url, { headers: req.headers }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
    }
    if (p === '/sb/auth/v1/token') {
      const body = JSON.parse(text || '{}');
      if (url.searchParams.get('grant_type') === 'refresh_token') { const id = refresh.get(body.refresh_token); return id ? send(200, session(id)) : send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); }
      const id = people[body.email];
      return id && body.password === PASSWORD ? send(200, session(id)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (p === '/sb/auth/v1/logout') return send(204);
    if (p.startsWith('/sb/rest/v1/')) {
      const me = who(req);
      if (!me) return send(401, { message: 'JWT expired' });
      const run = as(db, me);
      if (p.endsWith('/members')) return send(200, await run('select role from public.members'));
      if (p.endsWith('/rpc/save_records')) return send(200, await run('select * from public.save_records($1::jsonb)', [JSON.stringify(JSON.parse(text).items)]));
      if (p.endsWith('/rpc/student_progress')) return send(200, (await run('select public.student_progress() as p'))[0].p);
      if (p.endsWith('/records')) {
        const since = (url.searchParams.get('server_at') ?? '').replace('gte.', '') || '1970-01-01';
        const from = Number(url.searchParams.get('offset') ?? 0), limit = Number(url.searchParams.get('limit') ?? 1000);
        return send(200, await run('select kind, id, data, updated_at, server_at from public.records where server_at >= $1 order by server_at, kind, id offset $2 limit $3', [since, from, limit]));
      }
      return send(404, { message: 'not found' });
    }
    const file = path.join(root, p === '/' ? 'index.html' : path.normalize(p));
    let body, ext = path.extname(file);
    try { body = await readFile(file); } catch { body = await readFile(path.join(root, 'index.html')); ext = '.html'; }
    if (p === '/sw.js' && release) body = body + `\n// release ${release}\n`;
    res.writeHead(200, { 'content-type': types[ext] ?? 'application/octet-stream', 'cache-control': 'no-store', ...live }); res.end(body);
  } catch (e) { send(/row-level|permission denied/.test(e.message) ? 403 : 500, { message: e.message }); }
}).listen(port, () => console.log(`Local test server at ${origin}`));
