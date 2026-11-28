'use client'

import { useState } from 'react'
import Image from 'next/image'

const timezone = 'Europe/Istanbul'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
const hourFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' })
const number = value => value == null ? '—' : Number(value).toLocaleString('tr-TR')
const periodNames = ['Tüm Zamanlar', 'Bugün', 'Bu Hafta', 'Bu Ay']
const dateKey = date => dayFormat.format(new Date(date))
const dayOffset = (now, days) => dateKey(now - days * 86400000)
const sum = items => items.reduce((total, item) => total + Number(item.reads || 0), 0)
const countBy = (items, key) => items.reduce((counts, item) => {
  const id = String(item[key])
  counts.set(id, (counts.get(id) || 0) + 1)
  return counts
}, new Map())
const visitorId = row => row.kullanici_id || row.ziyaretci_id || row.oturum_id
const unique = (rows, key) => new Set(rows.map(key).filter(Boolean)).size

function Avatar({ profile }) {
  return <span className="kp-inline-identity">{profile?.avatar_url
    ? <Image src={profile.avatar_url} width={28} height={28} alt="" unoptimized />
    : <span className="kp-avatar" aria-hidden="true">{profile?.kullanici_adi?.slice(0, 1).toLocaleUpperCase('tr') || '?'}</span>}
  {profile?.kullanici_adi || 'Kullanıcı'}</span>
}

export function MetricStrip({ items }) {
  return <div className="kp-metrics">{items.map(([label, value, subtitle]) => <div className="kp-metric" key={label}><div>{label}<strong>{number(value)}</strong>{subtitle && <small>{subtitle}</small>}</div></div>)}</div>
}

function Bars({ values, label }) {
  const max = Math.max(1, ...values.map(item => item.value))
  if (!values.length) return <p>Bu veri için yetkili admin oturumu gerekiyor.</p>
  return <figure className="kp-bars" aria-label={label}>
    {values.map(item => <div key={item.label} title={item.label + ': ' + number(item.value)}>
      <small>{number(item.value)}</small><i style={{ '--bar-size': (100 * item.value / max) + '%' }} /><small>{item.label}</small>
    </div>)}
  </figure>
}

function timeBuckets(period, now) {
  if (period === 'Bugün') return Array.from({ length: 24 }, (_, hour) => ({
    key: dayOffset(now, 0) + ' ' + String(hour).padStart(2, '0'), label: String(hour).padStart(2, '0') + ':00',
  }))
  const count = period === 'Bu Hafta' ? 7 : 30
  return Array.from({ length: count }, (_, index) => {
    const key = dayOffset(now, count - index - 1)
    return { key, label: key.slice(8) + '/' + key.slice(5, 7) }
  })
}

function trend(rows, buckets, period, tally) {
  if (!rows) return []
  const byBucket = Map.groupBy(rows, row => dateKey(row.created_at) + (period === 'Bugün' ? ' ' + hourFormat.format(new Date(row.created_at)) : ''))
  return buckets.map(bucket => ({ label: bucket.label, value: tally(byBucket.get(bucket.key) || []) }))
}

function ranking(items, limit) {
  return [...items].filter(item => item.reads != null).sort((a, b) => b.reads - a.reads).slice(0, limit)
}

function viewRows(items, chapters) {
  return items.map(item => ({
    id: item.id,
    cells: [<span key="series" className="kp-ranked-title">{item.cover && <Image src={item.cover} width={34} height={51} unoptimized alt="" />}<strong>{item.title}</strong></span>, ...(chapters ? [item.number] : []), number(item.reads)],
  }))
}

function ViewsTable({ items, chapter = false, Table }) {
  return <Table headers={['Seri', ...(chapter ? ['Bölüm'] : []), 'Okuma']} rows={viewRows(items, chapter)} />
}

export function Statistics({ series, categories, data, ui }) {
  const { Panel, Tabs, Table } = ui
  const [period, setPeriod] = useState('Bugün')
  const [now] = useState(() => Date.now())
  const today = dayOffset(now, 0)
  const yesterday = dayOffset(now, 1)
  const visits = data?.visits
  const visitCount = condition => visits ? unique(visits.filter(row => condition(dateKey(row.created_at))), visitorId) : null
  const names = new Map(categories.map(item => [item.id, item]))
  const distribution = [...countBy(series.map(item => ({ category: item.category || '' })), 'category')].sort((a, b) => b[1] - a[1])
  const maxCategory = distribution[0]?.[1] || 1
  const buckets = timeBuckets(period, now)
  const chapters = series.flatMap(item => item.chapters.map(entry => ({ ...entry, cover: entry.cover || item.cover, id: item.id + ':' + entry.id, title: item.title })))
  return <>
    <MetricStrip items={[[ 'Seriler', series.length ], ['Kullanıcılar', data?.profiles?.length], ['Yorumlar', data?.comments?.length],
      ['Bugünkü ziyaretçiler', visitCount(day => day === today)], ['Dünkü ziyaretçiler', visitCount(day => day === yesterday)],
      ['Son 7 gün', visitCount(day => day >= dayOffset(now, 6) && day <= today)], ['Son 30 gün', visitCount(day => day >= dayOffset(now, 29) && day <= today)]]} />
    <Tabs values={periodNames.slice(1)} value={period} onChange={setPeriod} />
    <div className="kp-split equal">
      <Panel title="Yeni Kayıtlar"><Bars label="Yeni Kayıtlar" values={trend(data?.profiles, buckets, period, rows => rows.length)} /></Panel>
      <Panel title="Günlük Tekil Ziyaretçi"><Bars label="Günlük Tekil Ziyaretçi" values={trend(visits, buckets, period, rows => unique(rows, visitorId))} /></Panel>
    </div>
    <Panel title="Kategoriye Göre Seri Dağılımı"><ul className="kp-distribution">{distribution.map(([id, value]) => {
      const category = names.get(id)
      return <li key={id}><span className="kp-category-name">{category?.cover && <Image src={category.cover} width={28} height={28} unoptimized alt="" />}<strong>{category?.name || 'Diğer'}</strong></span>
        <meter min="0" max={maxCategory} value={value} aria-label={category?.name || 'Diğer'} /> <span>{number(value)} seri</span></li>
    })}</ul></Panel>
    <div className="kp-split equal">
      <Panel title="En Çok Açılan Seriler"><ViewsTable items={ranking(series, 5)} Table={Table} /></Panel>
      <Panel title="En Çok Açılan Bölümler"><ViewsTable items={ranking(chapters, 5)} chapter Table={Table} /></Panel>
    </div>
  </>
}

export function ReadingReport({ series, data, ui }) {
  const { Panel, Tabs, Table, SearchBox, matches } = ui
  const [period, setPeriod] = useState('Tüm Zamanlar')
  const [query, setQuery] = useState('')
  const [now] = useState(() => Date.now())
  const chapters = series.flatMap(item => item.chapters.map(entry => ({ ...entry, cover: entry.cover || item.cover, remoteId: entry.id, id: item.id + ':' + entry.id, title: item.title })))
  const windows = [null, dayOffset(now, 0), dayOffset(now, 6), dayOffset(now, 29)]
  const start = windows[periodNames.indexOf(period)]
  const today = windows[1]
  const within = (day, since) => day >= since && day <= today
  const scoped = (rows, since) => rows?.filter(row => within(row.goruntulenme_gunu, since))
  const reportCards = ['Tüm Zamanlar Okuma', 'Bugün Okuma', 'Haftalık Okuma', 'Aylık Okuma'].map((label, i) => {
    const a = i === 0 ? sum(series) : scoped(data?.seriesViews, windows[i])?.length
    const b = i === 0 ? sum(chapters) : scoped(data?.chapterViews, windows[i])?.length
    return [label, a == null || b == null ? null : a + b, 'Seri ' + number(a) + ' · Bölüm ' + number(b)]
  })
  const seriesCounts = countBy(scoped(data?.seriesViews, start) || [], 'seri_id')
  const chapterCounts = countBy(scoped(data?.chapterViews, start) || [], 'bolum_id')
  const listedSeries = start ? series.map(item => ({ ...item, reads: data?.seriesViews ? seriesCounts.get(String(item.id)) || 0 : null })) : series
  const listedChapters = start ? chapters.map(item => ({ ...item, reads: data?.chapterViews ? chapterCounts.get(String(item.remoteId)) || 0 : null })) : chapters
  const profiles = new Map((data?.profiles || []).map(item => [String(item.id), item]))
  const excluded = new Set((data?.team || []).map(row => String(row.profil_id)).filter(id => id !== 'null'))
  for (const member of data?.team || []) {
    const name = String(member.isim || '').toLocaleLowerCase('tr-TR').trim()
    if (!name) continue
    const match = [...profiles.values()].find(profile => String(profile.id) === String(member.profil_id))
      || [...profiles.values()].find(profile => String(profile.kullanici_adi || '').toLocaleLowerCase('tr-TR').includes(name))
    if (match) excluded.add(String(match.id))
  }
  const readers = countBy((data?.readerEvents || []).filter(row => !excluded.has(String(row.kullanici_id)) && (!start || within(dateKey(row.okundu_at), start))), 'kullanici_id')
  const winners = (data?.winners || []).slice(0,5).map(winner => ({
    id: winner.id, cells: [({gunluk:'Günlük',haftalik:'Haftalık',tum:'Tüm Zamanlar'})[winner.donem_tipi] || winner.donem_tipi,
      <Avatar key="user" profile={profiles.get(String(winner.kullanici_id))} />, winner.donem_anahtari || '—', number(winner.okuma_sayisi)],
  }))
  return <>
    <MetricStrip items={reportCards} />
    <Tabs values={periodNames} value={period} onChange={setPeriod} />
    {start && (!data?.seriesViews || !data?.chapterViews) && <p>Dönem ayrıntıları için yetkili admin oturumu gerekiyor.</p>}
    <div className="kp-split equal">
      <Panel title="En Çok Okuyanlar"><Table headers={['Okuyucu', 'Tamamlanan Bölüm']} rows={[...readers].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, reads]) => ({ id, cells: [<Avatar key="user" profile={profiles.get(id)} />, number(reads)] }))} />{!data?.readerEvents && <p>Okuyucu sıralaması için yetkili admin oturumu gerekiyor.</p>}</Panel>
      <Panel title="Son Okuma Ödülü Kazananları"><Table headers={['Dönem', 'Kazanan', 'Tarih', 'Okuma']} rows={winners} /></Panel>
    </div>
    <div className="kp-split equal">
      <Panel title="En Çok Okunan Seriler · İlk 10"><ViewsTable items={ranking(listedSeries, 10)} Table={Table} /></Panel>
      <Panel title="En Çok Okunan Bölümler · İlk 10"><ViewsTable items={ranking(listedChapters, 10)} chapter Table={Table} /></Panel>
    </div>
    <SearchBox label="Seri veya bölüm ara" value={query} onChange={setQuery} />
    <div className="kp-split equal">
      <Panel title="Tüm Serilerin Ayrı Ayrı Okuma Sayıları"><ViewsTable items={listedSeries.filter(item => matches(item.title, query))} Table={Table} /></Panel>
      <Panel title="Tüm Bölümlerin Ayrı Ayrı Okuma Sayıları"><ViewsTable items={listedChapters.filter(item => matches(item.title + ' ' + item.number, query))} chapter Table={Table} /></Panel>
    </div>
  </>
}
