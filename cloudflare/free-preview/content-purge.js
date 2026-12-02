import { authorizePreviewStaff, boundedBody } from './staff-request.js'

export function ownedMediaKey(value) {
  try {
    const url = new URL(value)
    if (url.origin !== 'https://cdn.konseycomics.com' || url.search || url.hash) return null
    const key = decodeURIComponent(url.pathname.slice(1))
    if (!/^(preview-uploads|kapaklar|bolum-kapaklari|site)\/[a-zA-Z0-9_./-]+$/.test(key) || key.split('/').some(part => !part || part === '.' || part === '..')) return null
    return key
  } catch { return null }
}

export async function cleanupContentMedia(env, fetcher = fetch, jobId) {
  if (!env.MEDIA_PREVIEW || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Cleanup unavailable')
  const headers = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
  const base = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '')
  const query = new URLSearchParams({ select: 'id,urls', order: 'created_at.asc', limit: '1', ...(jobId ? { id: `eq.${jobId}` } : {}) })
  const response = await fetcher(`${base}/rest/v1/content_media_cleanup?${query}`, { headers, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('Cleanup queue unavailable')
  for (const job of await response.json()) {
    const keys = [...new Set(job.urls.map(ownedMediaKey).filter(Boolean))]
    for (let offset = 0; offset < keys.length; offset += 1000) await env.MEDIA_PREVIEW.delete(keys.slice(offset, offset + 1000))
    const removed = await fetcher(`${base}/rest/v1/content_media_cleanup?id=eq.${job.id}`, { method: 'DELETE', headers, signal: AbortSignal.timeout(15000) })
    if (!removed.ok) throw new Error('Cleanup acknowledgment failed')
    await removed.body?.cancel()
  }
}

export async function purgeContent(request, env, fetcher = fetch) {
  const access = await authorizePreviewStaff(request, env, fetcher)
  if (access.error) return access.error
  let body
  try { body = JSON.parse(new TextDecoder().decode(await boundedBody(request, 8192))) } catch { return Response.json({ error: 'Geçersiz istek.' }, { status: 400 }) }
  if (!['series', 'chapter'].includes(body.kind) || !/^[a-f0-9-]{36}$/i.test(body.id || '') || typeof body.confirmation !== 'string' || !body.confirmation.trim()) return Response.json({ error: 'Silme onayı eksik.' }, { status: 400 })
  const response = await fetcher(`${access.base}/rest/v1/rpc/admin_content_purge_v1`, {
    method: 'POST', headers: { ...access.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_kind: body.kind, p_id: body.id, p_confirmation: body.confirmation }), signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) { await response.body?.cancel(); return Response.json({ error: 'İçerik silinemedi. Adını kontrol et; içerik çöp kutusunda olmalı.' }, { status: 409 }) }
  const result = await response.json()
  let mediaPending = false
  try { await cleanupContentMedia(env, fetcher, result.job_id) } catch { mediaPending = true }
  return Response.json({ ok: true, mediaPending })
}

export async function removedContentResponse(request, env, fetcher = fetch) {
  const url = new URL(request.url)
  if (!/^\/(seri|oku)\//.test(url.pathname)) return null
  let path
  try { path = decodeURIComponent(url.pathname).replace(/\/+$/, '') } catch { return new Response('Not found', { status: 404 }) }
  const response = await fetcher(`${env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/public_content_removed_v1`, {
    method: 'POST', headers: { apikey: env.NEXT_PUBLIC_SUPABASE_KEY, Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_path: path }), signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) { await response.body?.cancel(); return new Response('Temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } }) }
  if (!await response.json()) return null
  return new Response(request.method === 'HEAD' ? null : 'Bu içerik kalıcı olarak kaldırıldı.', { status: 410, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, noarchive', 'Content-Type': 'text/plain; charset=utf-8' } })
}
