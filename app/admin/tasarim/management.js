'use client'

import { useState } from 'react'
import Image from 'next/image'
import { ROLES, roleLabel } from '../../lib/roles'

const sampleUsers = [
  { id: 'sample-1', kullanici_adi: 'Örnek Okuyucu', rol: 'okuyucu', askiya_alindi: false },
  { id: 'sample-2', kullanici_adi: 'Örnek Yönetici', rol: 'yonetici', askiya_alindi: false },
]
const titleTypes = [{ id: 'series', name: 'Seri Bazlı' }, { id: 'level', name: 'Seviye Bazlı' }]
const amount = n => n == null ? '—' : n.toLocaleString('tr-TR')

export function TotalCount({ label, count, detail }) {
  return <div className="kp-metric kp-page-total">
    <div>{label}<strong>{amount(count)}</strong>{detail && <small>{detail}</small>}</div>
  </div>
}

function person(profile) {
  return <span key="person" className="kp-inline-identity">{profile.avatar_url
    ? <Image src={profile.avatar_url} width={28} height={28} unoptimized alt="" />
    : <span className="kp-avatar" aria-hidden="true">{profile.kullanici_adi?.slice(0, 1).toLocaleUpperCase('tr') || '?'}</span>}
  {profile.kullanici_adi || 'Kullanıcı'}</span>
}

function localNotice() {
  return 'Değişiklik yalnızca tasarım önizlemesine uygulandı.'
}

export function CommentsPage({ records, profiles, series, onChange, busy, isPublic, ui }) {
  const { Panel, Table, SearchBox, Choice, matches } = ui
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [confirm, setConfirm] = useState(null)
  const bySeries = new Map(series.map(item => [String(item.id), item]))
  const byUser = new Map(profiles.map(profile => [String(profile.id), profile]))
  return <>
    <TotalCount label="Toplam Yorum" count={records?.length} detail={records && isPublic ? 'Yayımlanmış içeriklerdeki yorumlar' : null} />
    <Panel title="Seri ve Bölüm Yorumları">
    {records == null && <p>Yorum kayıtları yüklenemedi veya bu oturumda erişilemiyor.</p>}
    <div className="kp-controls"><SearchBox label="Yorum veya kullanıcı ara" value={query} onChange={setQuery} />
      <Choice label="Seri filtresi" value={filter} onChange={setFilter} options={[{ id: '', name: 'Tüm Seriler' }, ...series.map(item => ({ id: String(item.id), name: item.title }))]} searchable />
    </div>
    <Table headers={['Kullanıcı', 'Seri / Bölüm', 'Yorum', 'Tarih', 'İşlemler']} rows={(records || []).flatMap(row => {
      const entry = bySeries.get(String(row.seri_id))
      const chapter = entry?.chapters.find(item => String(item.id) === String(row.bolum_id))
      const user = byUser.get(String(row.kullanici_id)) || { kullanici_adi: 'Kullanıcı' }
      if ((filter && filter !== String(row.seri_id)) || !matches([user.kullanici_adi, entry?.title, row.icerik].join(' '), query)) return []
      const path = entry?.slug && (chapter ? '/oku/' + encodeURIComponent(entry.slug) + '/' + chapter.number : !row.bolum_id ? '/seri/' + encodeURIComponent(entry.slug) : '')
      const href = path && path + '?yorum=' + encodeURIComponent(row.ust_yorum_id || row.id) + '#yorumlar'
      return [{ id: row.id, cells: [person(user), <div key="work"><strong>{entry?.title || 'Seri'}</strong><small>{chapter ? 'Bölüm ' + chapter.number : row.bolum_id ? 'Bölüm yorumu' : 'Seri yorumu'}</small></div>, row.icerik,
        row.created_at ? <time key="date" dateTime={row.created_at}>{new Date(row.created_at).toLocaleString('tr-TR', { timeZone:'Europe/Istanbul', dateStyle:'short', timeStyle:'short' })}</time> : '—',
        <div key="actions" className="kp-controls kp-row-actions">{href && <a className="kp-action-link" target="_blank" rel="noreferrer" href={href}>Yoruma Git</a>}
          {confirm === row.id ? <><button type="button" className="kp-danger" disabled={busy} onClick={async () => { if (await onChange(records.filter(item => item.id !== row.id && item.ust_yorum_id !== row.id), localNotice(), { id: row.id })) setConfirm(null) }}>Silmeyi Onayla</button><button type="button" onClick={() => setConfirm(null)}>Vazgeç</button></> : <button type="button" className="kp-danger" onClick={() => setConfirm(row.id)}>Sil</button>}</div>,
      ] }]
    })} />
    </Panel>
  </>
}

export function UsersPage({ profiles, onChange, busy, production, ui }) {
  const { Panel, SearchBox, Choice, Badge, matches } = ui
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Tümü')
  const [editing, setEditing] = useState(null)
  const [samples, setSamples] = useState(sampleUsers)
  const rows = profiles || (production ? [] : samples)
  async function update(id, patch) {
    const next = rows.map(item => item.id === id ? { ...item, ...patch } : item)
    if (profiles && !(await onChange(next, localNotice(), { id, patch }))) return
    if (!profiles) setSamples(next)
    setEditing(null)
  }
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  const midnight = new Date(today+'T00:00:00+03:00')
  const yesterday = new Date(+midnight-86400000)
  const week = new Date(+midnight-((new Date(today+'T12:00:00Z').getUTCDay()+6)%7)*86400000)
  const month = new Date(today.slice(0,7)+'-01T00:00:00+03:00')
  const countSince = (start,end) => profiles?.filter(profile => Date.parse(profile.created_at)>=+start && Date.parse(profile.created_at)<+end).length
  return <>
    <div className="kp-registration-metrics">
    <TotalCount label="Toplam Kullanıcı" count={profiles?.length} detail={profiles ? null : 'Gerçek toplam için admin oturumu gerekiyor'} />
    {[['Dünkü Kayıtlar',yesterday,midnight],['Bugünkü Kayıtlar',midnight,new Date()],['Bu Haftaki Kayıtlar',week,new Date()],['Bu Ayki Kayıtlar',month,new Date()]].map(([label,start,end]) => <TotalCount key={label} label={label} count={countSince(start,end)} />)}
    </div>
    <Panel title="Kullanıcı Yönetimi">
    {!profiles && <p>{production ? 'Kullanıcı kayıtları henüz yüklenmedi veya erişilemiyor.' : 'Örnek hesaplar gösteriliyor. Tüm kullanıcıları görmek için yetkili admin oturumu gerekiyor.'}</p>}
    <div className="kp-controls"><SearchBox label="Kullanıcı ara" value={query} onChange={setQuery} />
      <Choice label="Hesap durumu" value={filter} onChange={setFilter} options={['Tümü', 'Aktif', 'Banlı'].map(name => ({ id: name, name }))} />
    </div>
    <ul className="kp-user-list">{rows.filter(profile => matches(profile.kullanici_adi || '', query) && (filter === 'Tümü' || profile.askiya_alindi === (filter === 'Banlı'))).map(profile => <li className="kp-user-card" key={profile.id}>
      <div className="kp-user-main">
        {person(profile)}
        <span className="kp-user-created">Kayıt: {profile.created_at ? <time dateTime={profile.created_at}>{new Date(profile.created_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'})}</time> : '—'}</span>
        <div className="kp-user-state"><Badge value={roleLabel(profile.rol)} /><Badge value={profile.askiya_alindi ? 'Banlı' : 'Aktif'} /></div>
        {profile.rol !== 'kurucu' && <div className="kp-row-actions">
          <button type="button" aria-expanded={editing === profile.id} onClick={() => setEditing(editing === profile.id ? null : profile.id)}>Yetkiyi Düzenle</button>
          <button type="button" disabled={busy} className={profile.askiya_alindi ? 'kp-success' : 'kp-danger'} onClick={() => update(profile.id, { askiya_alindi: !profile.askiya_alindi })}>{profile.askiya_alindi ? 'Banı Kaldır' : 'Banla'}</button>
        </div>}
      </div>
      {editing === profile.id && <form className="kp-controls kp-user-editor" onSubmit={event => { event.preventDefault(); update(profile.id, { rol: new FormData(event.currentTarget).get('role') }) }}>
        <Choice label="Yetki" name="role" initial={profile.rol} options={ROLES.filter(role => role.value !== 'kurucu').map(role => ({ id: role.value, name: role.label }))} />
        <button type="submit" disabled={busy} className="kp-success">Yetkiyi Kaydet</button><button type="button" onClick={() => setEditing(null)}>Vazgeç</button>
      </form>}
    </li>)}</ul>
    </Panel>
  </>
}

export function TitlesPage({ records, unlocks, profiles, series, onChange, busy, ui }) {
  const { Panel, Field, Table, Choice, Badge } = ui
  const [editing, setEditing] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const byUser = new Map((profiles || []).map(profile => [String(profile.id), profile.kullanici_adi]))
  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = form.get('name').trim()
    const seriesId = form.get('series')
    if (!name || (editing.kazanma_tipi === 'series' && !seriesId)) return
    const next = {
      id: editing.id || String(Date.now()), isim: name, kazanma_tipi: editing.kazanma_tipi,
      seri_id: editing.kazanma_tipi === 'series' ? seriesId : null,
      gereken_seviye: editing.kazanma_tipi === 'level' ? Number(form.get('level')) : null, aktif: form.has('active'),
    }
    if (await onChange(editing.id ? (records || []).map(record => record.id === editing.id ? next : record) : [...(records || []), next], localNotice(), { record: next, id: editing.id })) setEditing(null)
  }
  const expandedName = records?.find(record => record.id === expanded)?.isim
  return <>
    <Panel title="Unvanların Kazanma Şartları">
      {unlocks == null && <p>Kazanma oranı ve unvanı kullanan kişiler için yetkili admin oturumu gerekiyor.</p>}
      <div className="kp-controls"><button type="button" className="kp-primary" onClick={() => setEditing({ kazanma_tipi: 'series', aktif: true })}>Yeni Unvan</button></div>
      {editing && <form className="kp-form kp-inline-add" key={editing.id || 'new'} onSubmit={save}>
        <Field label="Unvan Adı" name="name" defaultValue={editing.isim} required />
        <Choice label="Kazanma Şartı" options={titleTypes} value={editing.kazanma_tipi} onChange={value => setEditing({ ...editing, kazanma_tipi: value })} />
        {editing.kazanma_tipi === 'series' ? <Choice label="Seri" name="series" initial={String(editing.seri_id || '')} options={[{ id: '', name: 'Seri seç' }, ...series.map(item => ({ id: String(item.id), name: item.title }))]} searchable />
          : <Field label="Gereken Seviye" name="level" type="number" min="1" defaultValue={editing.gereken_seviye || 1} required />}
        <label className="kp-check"><input type="checkbox" name="active" defaultChecked={editing.aktif} /> Yeni kazanımlara açık</label>
        <div className="kp-controls"><button type="submit" disabled={busy} className="kp-primary">Kaydet</button><button type="button" onClick={() => setEditing(null)}>Vazgeç</button></div>
      </form>}
      <Table headers={['Unvan', 'Kazanma Şartı', 'Kazanan', 'Aktif Kullanan', 'Kazanılma Oranı', 'İşlemler']} rows={(records || []).filter(row => row.kazanma_tipi !== 'legacy').map(record => {
        const earned = unlocks?.filter(row => String(row.unvan_id) === String(record.id))
        const count = earned && new Set(earned.map(item => item.kullanici_id)).size
        const active = earned && new Set(earned.filter(item => item.one_cikarildi).map(item => item.kullanici_id)).size
        const percent = profiles?.length && count != null ? '%'+(100 * count / profiles.length).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '—'
        const condition = record.kazanma_tipi === 'level' ? 'Seviye ' + record.gereken_seviye : (series.find(item => String(item.id) === String(record.seri_id))?.title || 'Seri') + ' · Yayımlanan bölümlerin tamamı'
        return { id: record.id, cells: [<div key="title"><strong>{record.isim}</strong><small><Badge value={record.aktif ? 'Aktif' : 'Pasif'} /></small></div>, condition, amount(count), amount(active), percent,
          <div key="actions" className="kp-controls"><button type="button" onClick={() => setEditing(record)}>Düzenle</button>{earned && <button type="button" onClick={() => setExpanded(expanded === record.id ? null : record.id)}>Kazananları Gör</button>}</div>,
        ] }
      })} />
    </Panel>
    {expandedName && <Panel title={expandedName + ' · Kazananlar'}><Table headers={['Kullanıcı', 'Kullanım']} rows={(unlocks || []).filter(row => String(row.unvan_id) === String(expanded)).map(row => ({ id: row.kullanici_id, cells: [byUser.get(String(row.kullanici_id)) || 'Kullanıcı', row.one_cikarildi ? 'Aktif' : 'Kazanıldı'] }))} /></Panel>}
  </>
}

export function PagesPage({ pages, onChange, busy, production, ui }) {
  const { Panel, Table, Field, Badge } = ui
  const [editing, setEditing] = useState(null)
  return <Panel title="Sabit Sayfalar">
    <div className="kp-controls"><button type="button" className="kp-primary" onClick={() => setEditing({ yayinda: true })}>Yeni Sayfa</button></div>
    {editing && <form className="kp-form kp-inline-add" key={editing.id || 'new'} onSubmit={async event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const page = { id: editing.id || String(Date.now()), baslik: fields.get('name'), slug: fields.get('slug'), icerik: fields.get('content'), yayinda: fields.has('published') }
      if (await onChange(editing.id ? pages.map(item => item.id === editing.id ? page : item) : [...pages, page], localNotice(), { record: page, id: editing.id })) setEditing(null)
    }}>
      <Field label="Başlık" name="name" defaultValue={editing.baslik} required /><Field label="Adres Kısaltması" name="slug" defaultValue={editing.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" readOnly={production && Boolean(editing.id)} required />
      <label>İçerik<textarea name="content" rows="6" defaultValue={editing.icerik} /></label>
      <label className="kp-check"><input type="checkbox" name="published" defaultChecked={editing.yayinda} /> Yayında</label>
      <div className="kp-controls"><button type="submit" disabled={busy} className="kp-primary">Kaydet</button><button type="button" onClick={() => setEditing(null)}>Vazgeç</button></div>
    </form>}
    <Table headers={['Sayfa', 'Adres', 'Durum', 'İşlem']} rows={pages.map(item => ({ id: item.id, cells: [item.baslik, '/' + item.slug, <Badge key="state" value={item.yayinda ? 'Yayında' : 'Taslak'} />, <button key="edit" type="button" onClick={() => setEditing(item)}>Düzenle</button>] }))} />
  </Panel>
}
