import { archiveCategory } from '../../lib/seriesArchive'
import { publicBrowser } from '../../lib/publicBrowser'
import { supabase } from '../../lib/supabase'
import { canManageSection, canUseStaffPrivileges } from '../../lib/roles'
import { fetchAllRows, isPublished } from '../../lib/seoRules'


function group(rows, key) {
  return Map.groupBy(rows, row => String(row[key]))
}

function localDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export async function loadPreviewData({ requireStaff = false } = {}) {
  let profile
  const { data: { session } } = await supabase.auth.getSession()
  if (session) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase.from('profiller').select('rol, askiya_alindi').eq('id', user.id).single()
      profile = data
    }
  }
  const admin = canUseStaffPrivileges(profile) && canManageSection(profile.rol, 'seriler')
  if (requireStaff && !admin) throw new Error('Yönetim yetkisi doğrulanamadı.')
  const db = admin ? supabase : publicBrowser
  const rows = (table, fields, order = 'id') => {
    let query = db.from(table).select(fields)
    if (table === 'seriler') query = query.is('silindi_at',null)
    return fetchAllRows(query.order(order).order('id'))
  }
  const siteSettings = admin && canManageSection(profile.rol, 'anasayfa')
    ? db.from('site_ayarlari').select('anahtar,deger').order('anahtar')
    : db.from('site_ayarlari').select('anahtar,deger').in('anahtar', ['anasayfa_hero_slider', 'seri_detay_vitrin', 'sosyal_medya']).order('anahtar')
  const [series, chapters, authors, artists, categories, genres, credits, artwork, team, settings] = await Promise.all([
    rows('seriler', 'id,created_at,baslik,slug,ozet,kapak_url,arkaplan_url,durum,tur,yil,kategori_id,turler,one_cikan,goruntuleme_sayisi,yayin_durumu,yayin_tarihi,kategori,kategoriler(isim)', 'baslik'),
    rows('bolumler', 'id,seri_id,sayi,baslik,kapak_url,silindi_at,yayin_durumu,yayin_tarihi,drive_link,indirme_link,pdf_indirme_link,cbr_indirme_link,cevirmen_id,balonlama_id,grafik_id,goruntuleme_sayisi'),
    rows('yazarlar', 'id,isim,biyografi,fotograf_url', 'isim'),
    rows('cizerler', 'id,isim,biyografi,fotograf_url', 'isim'),
    rows('kategoriler', 'id,isim,resim_url', 'isim'),
    rows('turler', 'id,isim,resim_url', 'isim'),
    fetchAllRows(db.from('seri_yazarlar').select('seri_id,yazar_id').order('seri_id').order('yazar_id')),
    fetchAllRows(db.from('seri_cizerler').select('seri_id,cizer_id').order('seri_id').order('cizer_id')),
    rows('ekip', 'id,isim,avatar_url,profil_id', 'isim').catch(() => []),
    fetchAllRows(siteSettings).catch(() => []),
  ])
  const bySeries = group(chapters.filter(row => !row.silindi_at && (admin || isPublished(row))), 'seri_id')
  const byAuthor = group(credits, 'seri_id')
  const byArtist = group(artwork, 'seri_id')
  const crew = new Map(team.map(item => [String(item.id), item.isim]))
  const values = Object.fromEntries(settings.map(item => [item.anahtar, item.deger]))
  const records = items => items.map(item => ({ id: String(item.id), name: item.isim, description: item.biyografi, cover: item.fotograf_url || item.resim_url }))
  return {
    mode: admin ? 'real' : 'public',
    role: profile?.rol,
    pages: Object.entries(values).filter(([key, value]) => key.startsWith('sayfa_') && value?.baslik).map(([key, value]) => ({ id: key, ...value })),
    members: admin ? team.map(item => item.isim) : [],
    teamProfiles: team,
    catalog: { Yazarlar: records(authors), Çizerler: records(artists), Kategoriler: records(categories), Türler: records(genres) },
    slides: (Array.isArray(values.anasayfa_hero_slider) ? values.anasayfa_hero_slider : []).map((item, index) => {
      const linked = series.find(row => String(row.id) === String(item.seri_id))
      return {
        id: item.id || index, original: item, seriesId: item.seri_id == null ? '' : String(item.seri_id),
        title: item.baslik || linked?.baslik || 'Slayt ' + (index + 1),
        description: item.aciklama || linked?.ozet || '', badge: item.badge || 'Öne Çıkan',
        action: item.buton1_metin || 'İncele →', secondary: item.buton2_metin || 'Tüm Seriler',
        category: item.kategori_etiket || linked?.kategoriler?.isim || linked?.kategori, status: item.durum || linked?.durum,
        link: item.buton1_link || (linked?.slug ? '/seri/' + linked.slug : ''),
        cover: item.kapak_url || linked?.kapak_url,
        background: item.arka_plan_url || values.seri_detay_vitrin?.[String(item.seri_id)]?.arka_plan_url || linked?.arkaplan_url || linked?.kapak_url,
        zoom: item.arka_plan_zoom || 1, x: item.arka_plan_x ?? 50, y: item.arka_plan_y ?? 50, live: item.aktif !== false,
      }
    }),
    settings: {
      title: typeof values.meta_baslik === 'string' ? values.meta_baslik : '',
      description: typeof values.meta_aciklama === 'string' ? values.meta_aciklama : '',
      instagram: '', discord: '', twitter: '', youtube: '', facebook: '', ...(values.sosyal_medya || {}),
    },
    series: series.filter(item => admin || isPublished(item)).map(item => {
      const id = String(item.id)
      return {
        id, title: item.baslik, slug: item.slug, description: item.ozet, cover: item.kapak_url, background: values.seri_detay_vitrin?.[id]?.arka_plan_url || item.arkaplan_url,
        storedStatus:item.durum, createdAt:item.created_at, nextChapterNumber:Math.max(0,...chapters.filter(row => String(row.seri_id)===id).map(row => Number(row.sayi)||0))+1,
        publication: isPublished(item) ? 'yayinda' : item.yayin_durumu, publishedAt: item.yayin_tarihi,
        status: ({ 'Devam Eden': 'Devam Ediyor', 'Askıya Alındı': 'Ara Verildi' }[item.durum] || item.durum || 'Devam Ediyor'),
        format: item.tur === 'tek' ? 'Tek Sayılık' : 'Seri', year: item.yil, category: item.kategori_id == null ? '' : String(item.kategori_id), categoryName: archiveCategory(item),
        genres: Array.isArray(item.turler) ? item.turler.map(String) : [], featured: item.one_cikan, reads: item.goruntuleme_sayisi || 0,
        authors: (byAuthor.get(id) || []).map(row => String(row.yazar_id)),
        artists: (byArtist.get(id) || []).map(row => String(row.cizer_id)),
        chapters: (bySeries.get(id) || []).map(row => ({
          id: String(row.id), remote: admin ? 'admin' : 'public', number: row.sayi, title: row.baslik, cover: row.kapak_url, reads: row.goruntuleme_sayisi || 0,
          publication: row.yayin_durumu,
          status: isPublished(row) ? 'Yayında' : row.yayin_durumu === 'planlandi' ? 'Planlandı' : 'Taslak',
          publishDate: localDate(row.yayin_tarihi), publishedAt: row.yayin_tarihi, drive: row.drive_link, download: row.indirme_link, pdf: row.pdf_indirme_link, cbr: row.cbr_indirme_link,
          translator: crew.get(String(row.cevirmen_id)), lettering: crew.get(String(row.balonlama_id)), graphics: crew.get(String(row.grafik_id)),
        })),
      }
    }),
  }
}

export async function loadPreviewPages(chapterId, mode) {
  const db = mode === 'admin' ? supabase : publicBrowser
  const pages = await fetchAllRows(db.from('bolum_sayfalari').select('sira,gorsel_url').eq('bolum_id', chapterId).order('sira'))
  return pages.map((page, index) => ({ name: 'Sayfa ' + (index + 1), src: page.gorsel_url }))
}

async function loadAdminReaderEvents(role) {
  if (!canManageSection(role, 'okuma')) return null
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return null
  try {
    const result = await fetch('/api/admin/reading', { headers: { Authorization:'Bearer ' + session.access_token }, cache:'no-store' })
    if (!result.ok) return null
    const body = await result.json()
    return Array.isArray(body.events) ? body.events : null
  } catch { return null }
}

export async function loadPreviewAdminDetails(role) {
  const enabled = (section, query) => canManageSection(role, section)
    ? fetchAllRows(query).catch(() => null)
    : Promise.resolve(null)
  const start = new Date(Date.now() - 31 * 86400000).toISOString()
  const [profiles, comments, visits, seriesViews, chapterViews, readerEvents, winners, titles, unlocks] = await Promise.all([
    enabled('kullanicilar', supabase.from('profiller').select('id,kullanici_adi,avatar_url,rol,askiya_alindi,created_at').order('id')),
    enabled('yorumlar', supabase.from('yorumlar').select('id,kullanici_id,seri_id,bolum_id,ust_yorum_id,icerik,created_at').eq('silindi', false).order('created_at', { ascending: false }).order('id')),
    enabled('istatistik', supabase.from('ziyaretler').select('id,created_at,oturum_id,ziyaretci_id,kullanici_id').gte('created_at', start).order('id')),
    enabled('okuma', supabase.from('seri_goruntuleme_kayitlari').select('seri_id,goruntulenme_gunu').gte('goruntulenme_gunu', start.slice(0, 10)).order('goruntulenme_gunu').order('seri_id')),
    enabled('okuma', supabase.from('bolum_goruntuleme_kayitlari').select('bolum_id,goruntulenme_gunu').gte('goruntulenme_gunu', start.slice(0, 10)).order('goruntulenme_gunu').order('bolum_id')),
    loadAdminReaderEvents(role),
    enabled('okuma', supabase.from('okuyucu_liderlik_odulleri').select('id,donem_tipi,donem_anahtari,kullanici_id,okuma_sayisi').order('created_at', { ascending: false }).order('id')),
    enabled('unvanlar', supabase.from('unvan_tanimlari').select('id,isim,kazanma_tipi,gereken_seviye,seri_id,aktif').order('siralama').order('id')),
    enabled('unvanlar', supabase.from('kullanici_unvanlari').select('unvan_id,kullanici_id,one_cikarildi').order('unvan_id').order('kullanici_id')),
  ])
  const {data:team} = await supabase.from('ekip').select('profil_id,isim')
  return { profiles, comments, visits, seriesViews, chapterViews, readerEvents, winners, titles, unlocks, team:team || [] }
}

export async function loadPreviewPublicDetails(series) {
  const visibleSeries = new Set(series.map(item => String(item.id)))
  const visibleChapters = new Set(series.flatMap(item => item.chapters.map(chapter => String(chapter.id))))
  const [comments, profiles, titles] = await Promise.all([
    fetchAllRows(publicBrowser.from('yorumlar').select('id,kullanici_id,seri_id,bolum_id,ust_yorum_id,icerik,created_at').eq('silindi', false).order('created_at', { ascending: false }).order('id')).catch(() => null),
    fetchAllRows(publicBrowser.from('public_profiller').select('id,kullanici_adi,avatar_url').order('id')).catch(() => []),
    fetchAllRows(publicBrowser.from('unvan_tanimlari').select('id,isim,kazanma_tipi,gereken_seviye,seri_id,aktif').eq('aktif', true).order('siralama').order('id')).catch(() => null),
  ])
  return {
    comments: comments?.filter(row => visibleSeries.has(String(row.seri_id)) && (!row.bolum_id || visibleChapters.has(String(row.bolum_id)))),
    publicProfiles: profiles,
    titles,
  }
}

export async function loadPreviewForum() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const response = await fetch('/api/community/moderation', { headers: { Authorization: 'Bearer ' + session.access_token } })
  return response.ok ? response.json() : null
}

function workspaceTask(row, team) {
  return {
    id: String(row.id), seriesId: String(row.seri_id), chapter: Number(row.bolum_no),
    personId: String(row.sorumlu_id),
    person: team.find(member => String(member.id) === String(row.sorumlu_id))?.isim || 'Ekip üyesi',
    title: row.baslik, stage: row.asama, due: row.teslim_tarihi || '',
  }
}

export async function loadWorkspaceTasks(team) {
  const rows = await fetchAllRows(supabase.from('admin_team_tasks').select('id,seri_id,bolum_no,sorumlu_id,baslik,asama,teslim_tarihi')
    .order('teslim_tarihi', { nullsFirst: false }).order('id'))
  return rows.map(row => workspaceTask(row, team))
}

export async function saveWorkspaceTask(task, team) {
  if (!task.personId) throw new Error('Bir ekip üyesi seç.')
  const payload = {
    seri_id: task.seriesId, bolum_no: task.chapter, sorumlu_id: task.personId,
    baslik: task.title, asama: task.stage, teslim_tarihi: task.due || null,
  }
  const query = task.id ? supabase.from('admin_team_tasks').update(payload).eq('id', task.id)
    : supabase.from('admin_team_tasks').insert(payload)
  const { data, error } = await query.select('id,seri_id,bolum_no,sorumlu_id,baslik,asama,teslim_tarihi').single()
  if (error) throw error
  return workspaceTask(data, team)
}

export async function loadContentTrash() {
  return fetchAllRows(supabase.rpc('admin_content_trash_list_v1', {}, { get:true }).order('deleted_at',{ascending:false}).order('id'))
}
