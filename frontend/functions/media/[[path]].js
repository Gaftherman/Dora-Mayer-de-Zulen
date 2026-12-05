export async function onRequestGet({ request, env }) {
  const path = new URL(request.url).pathname.slice('/media/'.length);
  if (!/^published\/[0-9]+_[0-9]+\/[0-9a-f]{16}\/photo-(480|768|1280|1920)\.(avif|webp)$/.test(path) || !env.PUBLIC_MEDIA)
    return new Response(null, {status:404});
  const object = await env.PUBLIC_MEDIA.get(path);
  if (!object) return new Response(null,{status:404});
  return new Response(object.body, {headers:{
    'Content-Type':path.endsWith('.webp')?'image/webp':'image/avif',
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
  }});
}
