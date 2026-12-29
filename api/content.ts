// Hands over the study content, but only to someone who is signed in and is a member.
// This keeps the content out of the app's public files, where anyone with the address could read it.
import pack from '../server/pack.json' with { type: 'json' };

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' },
});

export async function GET(request: Request): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return reply(500, { error: 'not-configured' });
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return reply(401, { error: 'signed-out' });
  // The database decides. A real member sees exactly one row here; anyone else sees none or is refused.
  let answer: Response;
  try {
    answer = await fetch(`${url}/rest/v1/members?select=role`, { headers: { apikey: key, authorization: `Bearer ${token}` } });
  } catch {
    return reply(503, { error: 'unavailable' });
  }
  if (answer.status === 401) return reply(401, { error: 'signed-out' });
  if (!answer.ok) return reply(answer.status === 403 ? 403 : 503, { error: 'unavailable' });
  const rows = await answer.json() as { role: string }[];
  if (rows.length !== 1) return reply(403, { error: 'not-a-member' });
  const has = new URL(request.url, 'http://localhost').searchParams.get('has');
  return reply(200, has === pack.hash ? { same: true, role: rows[0]!.role } : { role: rows[0]!.role, pack });
}
