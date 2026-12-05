// Pages Functions binding API_ORIGIN is the HTTPS origin of this school's Caddy.
export async function onRequest({ request, env }) {
  const source = new URL(request.url);
  let upstream;
  try { upstream = new URL(env.API_ORIGIN); } catch { return new Response(null, { status: 503 }); }
  if (upstream.protocol !== 'https:' || upstream.origin === source.origin) return new Response(null, { status: 503 });
  upstream.pathname = source.pathname;
  upstream.search = source.search;
  const headers = new Headers(request.headers);
  headers.delete('Host');
  headers.delete('Forwarded');
  headers.delete('X-Forwarded-For');
  headers.delete('CF-Connecting-IP');
  headers.delete('X-School-Client-IP');
  const client = request.headers.get('CF-Connecting-IP');
  if (client) headers.set('X-School-Client-IP', client);
  headers.set('X-School-Proxy', env.ORIGIN_PROXY_TOKEN || '');
  const response = await fetch(upstream, {
    method: request.method, headers, body: ['GET','HEAD'].includes(request.method) ? undefined : request.body,
    redirect: 'manual'
  });
  const result = new Response(response.body, response);
  result.headers.set('Cache-Control', 'private, no-store');
  return result;
}
