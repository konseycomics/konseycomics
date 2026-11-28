import { createClient } from '@supabase/supabase-js'
import { canManageSection, canUseStaffPrivileges } from './roles.js'
import { fetchAllRows } from './seoRules.js'

const response = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
})

export async function adminReading(request, { env = process.env, create = createClient } = {}) {
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return response({ error: 'Unauthorized.' }, 401)
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const key = env.NEXT_PUBLIC_SUPABASE_KEY
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || !serviceKey) return response({ error: 'Reading service unavailable.' }, 503)
  try {
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const publicClient = create(url, key, options)
    const { data, error } = await publicClient.auth.getUser(token)
    if (error || !data?.user) return response({ error: 'Unauthorized.' }, 401)
    const admin = create(url, serviceKey, options)
    const { data: profile, error: profileError } = await admin.from('profiller')
      .select('rol,askiya_alindi').eq('id', data.user.id).maybeSingle()
    if (profileError || !canUseStaffPrivileges(profile) || !canManageSection(profile.rol, 'okuma')) {
      return response({ error: 'Forbidden.' }, 403)
    }
    // Normal reader RLS deliberately exposes only the reader's own events.
    // Resolve report data on the server only after verifying report permission.
    const events = await fetchAllRows(admin.from('kullanici_bolum_okumalari')
      .select('kullanici_id,bolum_id,okundu_at').gte('completion_ratio', 0.7).gte('okuma_suresi_sec', 15).order('id'))
    return response({ events })
  } catch {
    return response({ error: 'Reading report could not be loaded.' }, 503)
  }
}
