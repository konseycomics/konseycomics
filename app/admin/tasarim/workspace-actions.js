import { supabase } from '../../lib/supabase'

const catalogTables = { Yazarlar: 'yazarlar', Çizerler: 'cizerler', Kategoriler: 'kategoriler', Türler: 'turler' }

async function one(query, fields) {
  const { data, error } = await query.select(fields).single()
  if (error) throw error
  return data
}

export async function writeCatalog(type, entry, id, icon) {
  const table = supabase.from(catalogTables[type])
  const payload = { isim: entry.name }
  if (icon) payload.resim_url = icon
  const row = await one(id ? table.update(payload).eq('id', id) : table.insert(payload), 'id,isim')
  return { ...entry, id: String(row.id), name: row.isim, cover: icon || entry.cover }
}

export async function writeCommentRemoval(id) {
  await one(supabase.from('yorumlar').update({ silindi: true }).eq('id', id), 'id')
}

export async function writeProfile(id, patch) {
  const changes = {}
  if (patch.rol) changes.rol = patch.rol
  if (typeof patch.askiya_alindi === 'boolean') changes.askiya_alindi = patch.askiya_alindi
  return one(supabase.from('profiller').update(changes).eq('id', id), 'id,rol,askiya_alindi')
}

export async function writeTitle(title, id) {
  const table = supabase.from('unvan_tanimlari')
  const level = title.kazanma_tipi === 'level'
  const payload = {
    isim: title.isim, kazanma_tipi: title.kazanma_tipi, gereken_seviye: title.gereken_seviye,
    seri_id: title.seri_id, aktif: title.aktif,
    aciklama: level ? 'Seviye ' + title.gereken_seviye : 'Yayımlanmış tüm bölümleri okuyarak kazanılır.',
    siralama: level ? title.gereken_seviye : 100,
  }
  return one(id ? table.update(payload).eq('id', id)
    : table.insert({ ...payload, kod: 'unvan_' + crypto.randomUUID() }),
  'id,isim,kazanma_tipi,gereken_seviye,seri_id,aktif')
}

export async function writeSetting(key, value) {
  return one(supabase.from('site_ayarlari').upsert({
    anahtar: key, deger: value, guncellendi_at: new Date().toISOString(),
  }, { onConflict: 'anahtar' }), 'anahtar')
}

export async function writeSeo(settings) {
  const timestamp = new Date().toISOString()
  const { data, error } = await supabase.from('site_ayarlari').upsert([
    { anahtar: 'meta_baslik', deger: settings.title, guncellendi_at: timestamp },
    { anahtar: 'meta_aciklama', deger: settings.description, guncellendi_at: timestamp },
  ], { onConflict: 'anahtar' }).select('anahtar')
  if (error || data?.length !== 2) throw new Error(error?.message || 'SEO ayarları kaydedilemedi.')
}

export async function writePage(page, id) {
  const key = id || 'sayfa_' + page.slug
  const value = { baslik: page.baslik, slug: page.slug, icerik: page.icerik, yayinda: page.yayinda }
  const table = supabase.from('site_ayarlari')
  const payload = { anahtar: key, deger: value, guncellendi_at: new Date().toISOString() }
  await one(id ? table.update(payload).eq('anahtar', id) : table.insert(payload), 'anahtar')
  return { id: key, ...value }
}

export async function writeForumAction(action, payload) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Admin oturumu bulunamadı.')
  const route = action.startsWith('report_') ? '/api/community/moderation' : '/api/community/topics/manage'
  const response = await fetch(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ action, ...payload }),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.error || 'Forum işlemi kaydedilemedi.')
  }
}
