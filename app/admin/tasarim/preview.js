'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Trash2, Eye, Activity, ArrowDown, ArrowUp, GripVertical, BookOpen, ChartNoAxesColumnIncreasing, CheckSquare, Clock, Images, Layers, Plus, Search, CalendarDays, Settings, MessageSquare, Award, Tag, PenLine, Share2, FileText, UserCircle, Users, X, LogOut, ExternalLink } from 'lucide-react'
import { slidePublicationStatus, sliderOrderValues, sliderEditValues } from './slider-state'
import { roleLabel } from '../../lib/roles'
import { normalizeArchiveText } from '../../lib/seriesArchive'
import './preview.css'
import { Statistics, ReadingReport } from './reports'
import { CommentsPage, UsersPage, TitlesPage, PagesPage } from './management'
import { loadContentTrash, loadPreviewData, loadPreviewPages, loadPreviewAdminDetails, loadPreviewPublicDetails, loadPreviewForum, loadWorkspaceTasks, saveWorkspaceTask } from './preview-data'
import { supabase } from '../../lib/supabase'
import { uploadAdminImage } from '../ui'
import { writeCatalog, writeCommentRemoval, writeProfile, writeTitle, writeSetting, writeSeo, writePage, writeForumAction } from './workspace-actions'

async function requirePublishWorkspace() {
  const { data, error } = await supabase.rpc('admin_publish_workspace_ready_v1', {}, { get: true })
  if (error || data !== true) throw new Error('Yayın kayıt hizmeti hazır değil. Admin yetkisini ve Supabase geçişini kontrol edin.')
}

function publishError(error) {
  return ({
    DUPLICATE_CHAPTER: 'Bu bölüm numarası aynı seride zaten var.',
    INVALID_SCHEDULE: 'Planlamak için ileri bir tarih ve saat seç.',
    SERIES_NOT_PUBLISHED: 'Bölümden önce seriyi yayımla veya seri yayınıyla uyumlu bir tarih seç.',
    INVALID_PAGES: 'En fazla 300 geçerli sayfa görseli eklenebilir.',
  })[error?.message] || error?.message || 'Kayıt tamamlanamadı.'
}

async function notifyChapter(item, chapter, availableAt) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  const response = await fetch('/api/notifications/new-chapter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ seriId: item.id, seriBaslik: item.title, bolumBaslik: chapter.title, bolumNo: chapter.number, availableAt }),
  })
  return response.ok
}

const navigationGroups = [
  ['Panel', [['home', 'Genel Bakış', Activity], ['homepage', 'Hero Slider', Images], ['scheduled', 'Planlananlar', CalendarDays]]],
  ['İçerik', [['series', 'Seriler', Layers], ['credits', 'Yazarlar & Çizerler', PenLine], ['taxonomy', 'Türler & Kategoriler', Tag], ['team', 'Ekip ve İş Takibi', CheckSquare]]],
  ['Topluluk', [['community', 'Konsey Planet', Users], ['comments', 'Yorumlar', MessageSquare], ['users', 'Kullanıcılar', UserCircle], ['titles', 'Unvanlar', Award]]],
  ['Raporlar', [['stats', 'İstatistikler', ChartNoAxesColumnIncreasing], ['reads', 'Okuma Sayıları', BookOpen]]],
  ['Site', [['pages', 'Sayfalar', FileText], ['settings', 'SEO', Settings], ['social', 'Sosyal Medya', Share2]]],
]
const ARCHIVE_CATEGORIES = [
  { name: 'Marvel', logo: '/brands/marvel.png' },
  { name: 'DC', logo: '/brands/dc.png' },
  { name: 'Bağımsız', logo: '/brands/independent.png' },
  { name: 'Yerli Eserler', logo: '/brands/local.png' },
]
const navigation = navigationGroups.flatMap(([, entries]) => entries)
const demoId = () => Date.now()
const art = name => '/demo/admin/' + name + '.webp'
const titles = ['Kayıp Yemin', 'Çelik Ufuk', 'Gölge Avcısı', 'Son Durak: Dünya', 'Mavi Sarkaç', 'Kızıl Sınır']
const stages = ['Çeviri', 'Balonlama', 'Kontrol', 'Yayına Hazır']
const catalogNames = { Yazarlar: 'Yazar', Çizerler: 'Çizer', Kategoriler: 'Kategori', Türler: 'Tür' }
const initialCatalog = {
  Yazarlar: [{ id: 'author-1', name: 'Arda Demir' }],
  Çizerler: [{ id: 'artist-1', name: 'Deniz Akın' }],
  Kategoriler: ARCHIVE_CATEGORIES.map(({ name, logo }) => ({ id: name, name, cover: logo })),
  Türler: ['Macera', 'Fantastik', 'Bilim Kurgu'].map(name => ({ id: name, name })),
}
const seriesStatuses = ['Devam Ediyor', 'Ara Verildi', 'Tamamlandı', 'Tek Sayılık']
const members = ['Elif', 'Mert', 'Deniz']
const initialSeries = titles.map((title, id) => ({
  id, title, category: ARCHIVE_CATEGORIES[id % ARCHIVE_CATEGORIES.length].name, cover: art('series-' + id), status: ['Yayında', 'Devam Ediyor', 'Ara Verildi', 'Tamamlandı'][id % 4],
  description: id === 0 ? 'Unutulmuş bir yemin, yıkılmış bir krallık ve geri dönmek zorunda olan bir kahraman.' : '',
  chapters: Array.from({ length: 6 }, (_, i) => ({
    id: i, number: 37 - i, status: ['Taslak', 'Yayında', 'Yayında', 'Planlandı'][i % 4], publishDate: i === 3 ? '2099-12-01T20:00' : '', cover: id === 0 ? art('chapter-' + i) : null,
  })),
}))
const taskExamples = [
  ['Çeviri', 'İlk çeviriyi hazırla'],
  ['Balonlama', 'Diyalogları balonlara yerleştir'],
  ['Kontrol', 'Son okumayı yap'],
  ['Yayına Hazır', 'Yayın paketini hazırla'],
  ['Çeviri', 'Çeviri taslağını tamamla'],
  ['Balonlama', 'Son sayfaların balonlaması'],
]

function buildTaskExamples(series) {
  const available = series.filter(item => item.chapters.length)
  if (!available.length) return []
  return taskExamples.map(([stage, title], index) => {
    const item = available[index % available.length]
    return {
      id: 'example-task-' + index, seriesId: item.id, chapter: index === 0 ? Math.floor(Math.max(0, ...item.chapters.map(chapter => Number(chapter.number) || 0))) + 1 : item.chapters[0].number,
      stage, title, person: index === 0 ? 'Deniz' : members[index % members.length], example: true,
      due: new Date(Date.now() + (index + 1) * 86400000).toISOString().slice(0, 10),
    }
  })
}

const initialSlides = titles.slice(0, 4).map((title, id) => ({
  id, title, link: '', cover: id === 0 ? art('hero') : art('series-' + id), live: id !== 3,
}))
const badgeColors = { Hazır: 'green', Yayında: 'green', 'Yayına Hazır': 'green', 'Devam Ediyor': 'blue', 'Devam Eden':'blue', 'Askıya Alındı':'amber', Taslak: 'neutral', Çeviri: 'blue', Balonlama: 'amber', 'Ara Verildi': 'amber', Kontrol: 'purple', Planlandı: 'blue', Tamamlandı: 'green', İncelemede: 'amber', Onaylandı: 'green', Kilitlendi: 'purple' }

function Badge({ value }) {
  return <span className={'kp-badge ' + (badgeColors[value] || '')}>{value}</span>
}

function Picture({ src, wide = false }) {
  return <div className={wide ? 'kp-art wide' : 'kp-art'}>{src ? <Image src={src} width={wide ? 600 : 192} height={wide ? 246 : 288} alt="" unoptimized /> : <BookOpen aria-hidden="true" />}</div>
}

function SiteHero({ item, seriesPage = false, onPosition }) {
  return <div className={'kp-site-hero' + (seriesPage ? ' series' : '')} aria-label={seriesPage ? 'Seri sayfası önizlemesi' : 'Site görünümü önizlemesi'}
    onPointerDown={onPosition ? event => { event.currentTarget.setPointerCapture(event.pointerId) } : undefined}
    onPointerMove={onPosition ? event => { if (event.buttons !== 1) return; const box = event.currentTarget.getBoundingClientRect(); onPosition({ x: Math.max(0, Math.min(100, (event.clientX-box.left)/box.width*100)), y: Math.max(0, Math.min(100, (event.clientY-box.top)/box.height*100)) }) } : undefined}>
    {(item?.background || item?.cover) && <Image className="kp-hero-background" style={{objectPosition:(item.x ?? 50)+'% '+(item.y ?? 50)+'%',transform:'scale('+(item.zoom || 1)+')'}} src={item.background || item.cover} width={900} height={420} alt="" unoptimized />}
    <div className="kp-hero-content">
      <div>{item?.badge && <span className="kp-badge purple">{item.badge}</span>}
        <h3>{item?.title || 'Seri başlığı'}</h3>
        {item?.description && <p>{item.description}</p>}
        <div className="kp-controls"><span className="kp-hero-action">{item?.action || (seriesPage ? 'Okumaya Başla' : 'İncele →')}</span>{!seriesPage && <span className="kp-hero-secondary">{item?.secondary || 'Tüm Seriler'}</span>}</div>
        <div className="kp-controls">{item?.category && <Badge value={item.category} />}{item?.status && <Badge value={item.status} />}</div>
      </div>
      {seriesPage && item?.cover && <Picture src={item.cover} />}
    </div>
  </div>
}

function Panel({ title, children }) {
  return <section className="kp-panel"><h2>{title}</h2>{children}</section>
}

function Tabs({ values, value, onChange }) {
  return <div className="kp-tabs">{values.map(tab => <button type="button" key={tab} aria-pressed={value === tab} onClick={() => onChange(tab)}>{tab}</button>)}</div>
}

function Table({ headers, rows }) {
  return <div className="kp-table"><table><thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead><tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, i) => <td key={headers[i]}>{cell}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="kp-empty">Sonuç bulunamadı.</p>}</div>
}

function Field({ label, ...props }) {
  return <label>{label}<input {...props} /></label>
}

function Choice({ label, name, options, value, onChange, multiple, searchable, initial }) {
  const [local, setLocal] = useState(initial ?? (multiple ? [] : options[0]?.id))
  const [query, setQuery] = useState('')
  const details = useRef(null)
  const selection = value ?? local
  const ids = multiple ? selection : [selection]
  const visible = options.filter(item => matches(item.name, query))
  return <div className="kp-choice">
    {name && ids.filter(id => id !== undefined).map(id => <input key={id} type="hidden" name={name} value={id} />)}
    {name && <strong>{label}</strong>}
    <details ref={details} onKeyDown={event => { if (event.key === 'Escape') { details.current.open = false; details.current.querySelector('summary').focus() } }}>
      <summary aria-label={label}>{options.filter(item => ids.includes(item.id)).map(item => item.name).join(', ') || 'Seç'}</summary>
      <div className="kp-choice-menu">
        {(multiple || searchable) && <SearchBox label={label + ' içinde ara'} value={query} onChange={setQuery} />}
        {visible.map(({ id, name }) => <button type="button" key={id} aria-pressed={ids.includes(id)} onClick={() => {
          const next = multiple ? (ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]) : id
          setLocal(next)
          onChange?.(next)
          if (!multiple) { details.current.open = false; details.current.querySelector('summary').focus() }
        }}>{name}{ids.includes(id) && <span aria-hidden="true">✓</span>}</button>)}
        {!visible.length && <small>Sonuç bulunamadı.</small>}
      </div>
    </details>
  </div>
}

const optionsFor = values => values.map(name => ({ id: name, name }))

function CreditField({ type, name, list, initial, onAdd }) {
  const [ids, setIds] = useState(initial)
  const [show, setShow] = useState(false)
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  async function add() {
    const title = text.trim()
    if (!title || adding) return
    const existing = list.find(item => item.name.toLocaleLowerCase('tr') === title.toLocaleLowerCase('tr'))
    setAdding(true)
    const entry = existing || await onAdd({ id: String(demoId()), name: title })
    setAdding(false)
    if (!entry) return
    setIds([...new Set([...ids, entry.id])])
    setText('')
    setShow(false)
  }
  return <div className="kp-stack">
    <Choice label={type} name={name} options={list} value={ids} onChange={setIds} multiple />
    {show && <div className="kp-inline-add">
      <Field label={catalogNames[type] + ' Adı'} value={text} autoFocus onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />
      <div className="kp-controls"><button type="button" className="kp-primary" onClick={add} disabled={adding || !text.trim()}>Ekle</button><button type="button" onClick={() => setShow(false)}>Vazgeç</button></div>
    </div>}
    <button type="button" className="kp-inline-button" aria-expanded={show} onClick={() => setShow(!show)}><Plus size={16} />Yeni {catalogNames[type]}</button>
  </div>
}

function UploadThumbnail({ image }) {
  const [dimensions, setDimensions] = useState('')
  return <>
    <Image src={image.src} width={1} height={1} unoptimized alt={image.name} draggable={false} onLoad={event => {
      const { naturalWidth, naturalHeight } = event.currentTarget
      setDimensions(naturalWidth + ' × ' + naturalHeight)
    }} />
    {dimensions && <small>{dimensions} px</small>}
  </>
}

function ImageUpload({ label, images, onChange, multiple, wide }) {
  const [error, setError] = useState('')
  const [target, setTarget] = useState(null)
  const dragged = useRef(null)

  function move(from, to) {
    if (from == null || from === to || to < 0 || to >= images.length) return
    const next = [...images]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onChange(next)
  }

  async function choose(event) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    try {
      const next = await Promise.all(files.map(async file => ({ name: file.name, src: await filePreview(file), file })))
      if (next.length) onChange(multiple ? [...images, ...next] : next)
      setError('')
    } catch {
      setError('Görsel okunamadı.')
    }
  }
  return <div className="kp-upload">
    <label className="kp-upload-button"><Images size={18} /><span>{label}</span><input aria-label={label} type="file" accept="image/*" multiple={multiple} onChange={choose} /></label>
    {error && <small role="alert">{error}</small>}
    {!!images.length && <div className={'kp-upload-images' + (wide ? ' banner' : multiple ? ' pages' : '')} aria-label={label + ' önizlemesi'}>
      {images.map((image, i) => <div className="kp-upload-card" key={i} data-drop={target === i || undefined}
        draggable={Boolean(multiple)} aria-label={multiple ? 'Sayfa ' + (i + 1) : undefined}
        onDragStart={multiple ? event => {
          dragged.current = i
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', String(i))
        } : undefined}
        onDragEnd={multiple ? () => { dragged.current = null; setTarget(null) } : undefined}
        onDragOver={multiple ? event => { if (dragged.current !== null) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setTarget(i) } } : undefined}
        onDrop={multiple ? event => { event.preventDefault(); move(dragged.current, i); dragged.current = null; setTarget(null) } : undefined}>
        <div className="kp-page-image"><UploadThumbnail key={image.src} image={image} /></div>
        <small className="kp-page-label" title={image.name}>{multiple ? 'Sayfa ' + (i + 1) : image.name}</small>
        <button className="kp-remove-image" type="button" draggable={false} aria-label={image.name + ' kaldır'} onClick={() => onChange(images.filter((_, index) => i !== index))}><X size={15} /></button>
        {multiple && <div className="kp-page-order">
          <span className="kp-grab" aria-hidden="true"><GripVertical size={16} /></span>
          <button type="button" aria-label={'Sayfa ' + (i + 1) + ' öne taşı'} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={16} /></button>
          <button type="button" aria-label={'Sayfa ' + (i + 1) + ' arkaya taşı'} disabled={i === images.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16} /></button>
        </div>}
      </div>)}
    </div>}
  </div>
}

function TaskPerson({ name, avatars = {} }) {
  const photo = avatars[name]
  return <span className="kp-task-person" title={name}>{photo
    ? <Image src={photo} width={27} height={27} alt="" unoptimized />
    : <span className="kp-task-initial" aria-hidden="true">{name?.slice(0, 1).toLocaleUpperCase('tr') || '?'}</span>}
    <span className="kp-task-person-name">{name}</span>
  </span>
}

function TaskEditor({ task, series, people, team, saving, onSave, onClose }) {
  const editor = useRef(null)
  const [seriesId, setSeriesId] = useState(String(task?.seriesId ?? ''))
  const [chapter, setChapter] = useState(String(task?.chapter ?? ''))
  const [message, setMessage] = useState('')
  const current = series.find(item => String(item.id) === seriesId)
  const linkedChapter = current?.chapters.find(item => Number(item.number) === Number(chapter))
  const suggest = id => {
    const item = series.find(entry => String(entry.id) === id)
    setSeriesId(id)
    setChapter(String(Math.floor(Math.max(0, ...(item?.chapters || []).map(entry => Number(entry.number) || 0))) + 1))
  }
  const assignees = team ? team.map(item => ({ id: String(item.id), name: item.isim }))
    : optionsFor([...new Set([...people, ...(task?.person ? [task.person] : [])])])
  useEffect(() => {
    editor.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    editor.current?.querySelector('input[name="title"]')?.focus({ preventScroll: true })
  }, [])
  return <section className="kp-panel kp-task-editor" ref={editor} aria-labelledby="kp-task-editor-title">
    <div className="kp-heading"><div><h2 id="kp-task-editor-title">{task ? 'Görevi Düzenle' : 'Yeni Görev Ata'}</h2><small>Seriyi, bölümü ve görevi üstlenecek kişiyi seç.</small></div>
      <button type="button" aria-label="Görev formunu kapat" onClick={onClose}><X size={18} /></button>
    </div>
    <form className="kp-form" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const title = data.get('title').trim()
      if (!title || !current || !(Number(chapter) > 0) || !data.get('person')) {
        setMessage('Görev adı, seri, bölüm ve sorumlu zorunlu.')
        return
      }
      onSave({ ...task, id: task?.id ?? demoId(), title, seriesId: current.id, chapter: Number(chapter),
        personId: team ? data.get('person') : null, person: assignees.find(item => item.id === data.get('person'))?.name, stage: data.get('stage'), due: data.get('due') })
    }}>
      <Field name="title" label="Görev Adı" placeholder="Örn. Son 5 sayfanın balonlaması" defaultValue={task?.title} maxLength={160} required />
      <div className="kp-task-fields">
        <Choice label="Seri" name="series" value={seriesId} onChange={suggest} options={series.map(item => ({ id: String(item.id), name: item.title }))} searchable />
        <div className="kp-task-number"><Field label="Bölüm Numarası" name="chapter" type="number" min="0.1" step="any" required value={chapter} onChange={event => setChapter(event.target.value)} />{current && chapter && <small>{linkedChapter ? 'Mevcut bölüme bağlanır' : 'Bölüm henüz eklenmedi'}</small>}</div>
        <Choice label="Sorumlu" name="person" initial={(team ? task?.personId : task?.person) ?? ''} options={assignees} searchable />
        <Choice label="Aşama" name="stage" initial={task?.stage || stages[0]} options={optionsFor(stages)} />
        <Field name="due" label="Teslim Tarihi" type="date" defaultValue={task?.due} />
      </div>
      {message && <p role="alert">{message}</p>}
      <div className="kp-controls"><button className="kp-success" type="submit" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Görevi Kaydet'}</button><button type="button" disabled={saving} onClick={onClose}>Vazgeç</button></div>
    </form>
  </section>
}

function Filter({ label, value, onChange, options }) {
  return <Choice label={label} value={value} onChange={onChange} options={optionsFor(options)} />
}

function SearchBox({ label, value, onChange }) {
  return <label className="kp-search"><Search size={17} /><input aria-label={label} placeholder={label + '…'} value={value} onChange={event => onChange(event.target.value)} /></label>
}

function matches(text, query) {
  return text.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr'))
}

function filePreview(file) {
  if (!file?.size) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export default function DesignPreview({ production = false, sections = {}, onExit }) {
  const [page, setPage] = useState('home')
  const [source, setSource] = useState('loading')
  const [pageLoad, setPageLoad] = useState('idle')
  const pageRequest = useRef(0)
  const [series, setSeries] = useState(initialSeries)
  const [trashView, setTrashView] = useState(false)
  const [trashRecords, setTrashRecords] = useState([])
  const [trashLoad, setTrashLoad] = useState('loading')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [purgeConfirmation, setPurgeConfirmation] = useState('')
  const [contentBusy, setContentBusy] = useState(false)
  const contentLock = useRef(false)
  const deleteRegion = useRef(null)
  const [selectedId, setSelectedId] = useState(null)
  const [tab, setTab] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Tümü')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [seriesSort, setSeriesSort] = useState('Yeni → Eski')
  const [seriesPublication, setSeriesPublication] = useState('taslak')
  const [sort, setSort] = useState('Yeni → Eski')
  const [catalog, setCatalog] = useState(initialCatalog)
  const [catalogEditor, setCatalogEditor] = useState(null)
  const [seriesText, setSeriesText] = useState({ title: '', description: '' })
  const [form, setFormState] = useState(null)
  function setForm(next) {
    const url = new URL(window.location.href)
    const previous = url.searchParams.get('ekran')
    const editor = next?.type === 'series' ? (next.item ? 'seri-duzenle' : 'yeni-seri')
      : next?.type === 'chapter' ? (next.chapter ? 'bolum-duzenle' : 'bolum-ekle')
      : next?.type === 'catalog' ? 'katalog-kaydi' : null
    if (editor) url.searchParams.set('ekran', editor)
    else url.searchParams.delete('ekran')
    if (editor !== previous || editor) {
      const method = editor && !previous ? 'pushState' : 'replaceState'
      window.history[method]({ ...window.history.state, konseyEditor: next && { ...next, draft: undefined, returnForm: undefined } }, '', url)
    }
    setFormState(next)
  }

  useEffect(() => {
    function restoreEditor() {
      if (production) return
      const editor = window.history.state?.konseyEditor
      if (editor) {
        setPage('series')
        setSelectedId(editor.item?.id ?? null)
        setTab(editor.type === 'catalog' ? 'Katalog' : 'Bölümler')
      }
      setFormState(editor || null)
    }
    const url = new URL(window.location.href)
    if (url.searchParams.has('ekran')) {
      url.searchParams.delete('ekran')
      window.history.replaceState({ ...window.history.state, konseyEditor: null }, '', url)
    }
    window.addEventListener('popstate', restoreEditor)
    return () => window.removeEventListener('popstate', restoreEditor)
  }, [production])
  const [chapterNumber, setChapterNumber] = useState('')
  const [chapterTitle, setChapterTitle] = useState('')
  const [autoChapterTitle, setAutoChapterTitle] = useState(true)
  const [chapterPublishDate, setChapterPublishDate] = useState('')
  const [chapterStatus, setChapterStatus] = useState('Taslak')
  const [chapterCover, setChapterCover] = useState([])
  const [chapterPages, setChapterPages] = useState([])
  const [seriesCover, setSeriesCover] = useState([])
  const [seriesBanner, setSeriesBanner] = useState([])
  const dialog = useRef(null)
  const formType = form?.type
  useEffect(() => {
    if (formType === 'person' && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [formType])
  const [notice, setNotice] = useState('')
  const [slides, setSlides] = useState(initialSlides)
  const [savedSlides, setSavedSlides] = useState(initialSlides)
  const [slideId, setSlideId] = useState(0)
  const [people, setPeople] = useState(members)
  const [tasks, setTasks] = useState(() => buildTaskExamples(initialSeries))
  const [taskEditor, setTaskEditor] = useState(null)
  const [taskSource, setTaskSource] = useState('loading')
  const [savingTask, setSavingTask] = useState(false)
  const [teamProfiles, setTeamProfiles] = useState([])
  const peopleOptions = [...new Set([...people, ...members])]
  const activeTasks = tasks.filter(task => !task.example)
  const [forumTab, setForumTab] = useState('Konular')
  const [forum, setForum] = useState(null)
  const [details, setDetails] = useState(null)
  const [sitePages, setSitePages] = useState([])
  const [settings, setSettings] = useState({ title: 'KonseyComics – Çizgi Roman ve Topluluk', description: '', instagram: '', discord: '', twitter: '', youtube: '', facebook: '' })
  const current = series.find(item => item.id === selectedId)
  const categoriesById = new Map(catalog.Kategoriler.map(item => [item.id, item]))
  const categoryCards = new Map(ARCHIVE_CATEGORIES.map(({ name, logo }) => {
    const key = normalizeArchiveText(name)
    const uploaded = catalog.Kategoriler.find(item => normalizeArchiveText(item.name) === key)
    return [key, { id: key, name, cover: uploaded?.cover || logo, count: 0 }]
  }))
  const categoryBySeries = new Map()
  for (const item of series) {
    const category = categoriesById.get(item.category)
    const name = category?.name || item.categoryName || 'Diğer'
    const key = normalizeArchiveText(name)
    categoryBySeries.set(item.id, key)
    if (!categoryCards.has(key)) categoryCards.set(key, { id: key, name, cover: category?.cover, count: 0 })
    categoryCards.get(key).count += 1
  }
  const libraryCategories = [...categoryCards.values()]
  const librarySeries = series.filter(item => matches(item.title, query)
    && (status === 'Tümü' || item.status === status || (status === 'Taslak' && item.publication === 'taslak') || (status === 'Planlandı' && item.publication === 'planlandi'))
    && (!categoryFilter || categoryBySeries.get(item.id) === categoryFilter)).sort((a,b) => seriesSort === 'En Çok Görüntülenen' ? (b.reads || 0)-(a.reads || 0) || a.title.localeCompare(b.title,'tr') : seriesSort === 'A → Z' ? a.title.localeCompare(b.title,'tr') : (seriesSort === 'Yeni → Eski' ? -1 : 1) * ((Date.parse(a.createdAt) || 0)-(Date.parse(b.createdAt) || 0)))
  const slide = slides.find(item => String(item.id) === String(slideId)) || slides[0]
  const homepageSlide = savedSlides.find(item => item.live && (!item.original?.baslangic_tarihi || Date.parse(item.original.baslangic_tarihi)<=Date.now()) && (!item.original?.bitis_tarihi || Date.parse(item.original.bitis_tarihi)>Date.now()))
  const [previewTime, setPreviewTime] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setPreviewTime(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const pending = [...series.filter(item => item.publication === 'planlandi' && Date.parse(item.publishedAt) > previewTime).map(item => ({item,chapter:{id:'series',cover:item.cover,publishDate:item.publishedAt,isSeries:true}})), ...series.flatMap(item => item.chapters.filter(chapter => chapter.status === 'Planlandı' && Date.parse(chapter.publishDate) > previewTime).map(chapter => ({ item, chapter }))) ]
    .sort((a, b) => Date.parse(a.chapter.publishDate) - Date.parse(b.chapter.publishDate))

  useEffect(() => {
    let active = true
    loadPreviewData({ requireStaff: production }).then(data => {
      if (!active) return
      if (!data) { setSource('demo'); return }
      setSeries(data.series)
      setCatalog(data.catalog)
      setPeople(data.members)
      setTeamProfiles(data.teamProfiles)
      setSlides(data.slides)
      setSavedSlides(data.slides)
      setSlideId(data.slides[0]?.id ?? null)
      setSettings(data.settings)
      setTasks(production ? [] : buildTaskExamples(data.series))
      if (production) loadWorkspaceTasks(data.teamProfiles).then(items => {
        if (active) { setTasks(items); setTaskSource('ready') }
      }).catch(() => { if (active) setTaskSource('error') })
      setSitePages(data.pages)
      const requests = data.mode === 'real'
        ? Promise.all([loadPreviewAdminDetails(data.role), loadPreviewPublicDetails(data.series)])
          .then(([admin, publicData]) => ({ ...admin, publicProfiles: publicData.publicProfiles, comments: admin.comments ?? publicData.comments, titles: admin.titles ?? publicData.titles }))
        : loadPreviewPublicDetails(data.series)
      requests.then(records => { if (active) setDetails(records) }).catch(() => {})
      if (data.mode === 'real') loadPreviewForum().then(records => { if (active) setForum(records) }).catch(() => {})
      setSource(data.mode)
    }).catch(() => { if (active) setSource('error') })
    return () => { active = false }
  }, [production])

  function go(next) {
    if (production && !['home','series','scheduled'].includes(next) && !(next === 'team' ? sections.tasks : sections[next])) return
    pageRequest.current += 1
    setPage(next)
    window.scrollTo(0, 0)
    setCatalogEditor(null)
    setTaskEditor(null)
    setSelectedId(null)
    setTrashView(false)
    setDeleteTarget(null)
    setTab(next === 'team' ? 'Görevler' : '')
    resetFilters()
    setNotice('')
    setForm(null)
  }

  async function storeTask(draft) {
    if (savingTask) return
    setNotice('')
    try {
      let task = draft
      if (production) {
        setSavingTask(true)
        task = await saveWorkspaceTask({ ...draft, id: taskEditor.task?.id }, teamProfiles)
      }
      setTasks(previous => taskEditor.task ? previous.map(item => item.id === task.id ? task : item) : [...previous, task])
      setTaskEditor(null)
      setNotice(production ? 'Görev kaydedildi.' : 'Görev önizlemede kaydedildi.')
    } catch {
      setNotice('Görev kaydedilemedi. Ekip ve görev izinlerini kontrol edip tekrar dene.')
    } finally { setSavingTask(false) }
  }

  useEffect(() => { if (deleteTarget) deleteRegion.current?.focus() }, [deleteTarget])
  useEffect(() => {
    if (!production || page !== 'series' || selectedId != null || !trashView) return
    let active = true
    setTrashLoad('loading')
    loadContentTrash().then(rows => { if (active) {setTrashRecords(rows);setTrashLoad('ready')} })
      .catch(() => {if(active) setTrashLoad('error')})
    return () => {active=false}
  }, [production,page,selectedId,trashView])

  async function changeContentTrash(target, action) {
    if (contentLock.current) return
    contentLock.current=true;setContentBusy(true)
    let committed=false
    try {
      const kind=target.kind || (target.chapter ? 'chapter' : 'series')
      const id=target.id ?? target.chapter?.id ?? target.item.id
      if (production) {
        const {error}=await supabase.rpc('admin_content_trash_v1',{p_kind:kind,p_id:id,p_action:action})
        if (error) throw error
        committed=true
        if(action==='trash') {
          if(kind==='series') {setSeries(rows=>rows.filter(item=>item.id!==id));go('series')}
          else {setSeries(rows=>rows.map(item=>({...item,chapters:item.chapters.filter(chapter=>chapter.id!==id)})));setForm(null)}
          setDeleteTarget(null)
        }
        const data=await loadPreviewData({requireStaff:true})
        setSeries(data.series);setSlides(data.slides);setSavedSlides(data.slides)
        setTrashRecords(await loadContentTrash());setTrashLoad('ready')
      } else if(action==='trash') {
        const record={id,kind,series_id:target.item.id,title:target.chapter?.title || target.item.title,cover:target.chapter?.cover || target.item.cover,deleted_at:new Date().toISOString(),chapter_count:kind==='series'?target.item.chapters.length:0,backup:target}
        setTrashRecords(rows=>[...rows,record]);setTrashLoad('ready')
        if(kind==='series'){setSeries(rows=>rows.filter(item=>item.id!==id));go('series')}
        else {setSeries(rows=>rows.map(item=>item.id===target.item.id?{...item,chapters:item.chapters.filter(chapter=>chapter.id!==id)}:item));setForm(null)}
        setDeleteTarget(null)
      } else {
        const backup=target.backup
        setSeries(rows=>kind==='series'?[...rows,backup.item]:rows.map(item=>item.id===backup.item.id?{...item,chapters:[...item.chapters,backup.chapter]}:item))
        setTrashRecords(rows=>rows.filter(item=>item.id!==id))
      }
      setNotice(action==='trash'?'İçerik çöp kutusuna taşındı.':'İçerik geri yüklendi.')
    } catch(error) {
      setNotice(committed?'İşlem tamamlandı ancak liste yenilenemedi. Sayfayı yenile.':error.message?.includes('RESTORE_SERIES_FIRST')?'Önce bu bölümün serisini çöp kutusundan geri yükle.':'İşlem kaydedilemedi: '+error.message)
    } finally {contentLock.current=false;setContentBusy(false)}
  }

  async function permanentlyDeleteContent(target) {
    if (contentLock.current || purgeConfirmation !== target.title) return
    contentLock.current=true;setContentBusy(true)
    let committed=false
    try {
      let mediaPending=false
      if(production) {
        const {data:{session}}=await supabase.auth.getSession()
        if(!session?.access_token) throw new Error('Oturum bulunamadı.')
        const response=await fetch('/api/admin/content/purge',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({kind:target.kind,id:target.id,confirmation:purgeConfirmation})})
        const result=await response.json()
        if(!response.ok) throw new Error(result.error || 'İçerik silinemedi.')
        committed=true;mediaPending=result.mediaPending
      }
      setTrashRecords(rows=>rows.filter(row=>row.id!==target.id));setDeleteTarget(null);setPurgeConfirmation('')
      setNotice(mediaPending?'İçerik kalıcı olarak silindi. Dosya temizliği sırada; otomatik tekrar denenecek.':'İçerik kalıcı olarak silindi. Geri yüklenemez.')
    } catch(error) {setNotice(committed?'İçerik silindi. Listeyi yenile.':error.message)}
    finally{contentLock.current=false;setContentBusy(false)}
  }

  function editSeries(item) {
    setDeleteTarget(null)
    setTrashView(false)
    setSeriesPublication(item?.publication || 'taslak')
    setSeriesText({ title: item?.title || '', description: item?.description || '' })
    setSeriesCover(item?.cover ? [{ name: 'Mevcut kapak', src: item.cover }] : [])
    setSeriesBanner(item?.background ? [{ name: 'Mevcut banner', src: item.background }] : [])
    setForm({ type: 'series', item })
  }

  function resetFilters() {
    setQuery('')
    setStatus('Tümü')
    setCategoryFilter('')
  }

  function openSeries(id) {
    setTrashView(false)
    go('series')
    setSelectedId(id)
    setTab('Bölümler')
  }

  function editChapter(item, chapter) {
    openSeries(item.id)
    const number = chapter?.number ?? Math.max(item.nextChapterNumber || 1, Math.max(0, ...item.chapters.map(entry => Number(entry.number) || 0)) + 1)
    setChapterNumber(String(number))
    setChapterTitle(chapter?.title || item.title + ' #' + number)
    setAutoChapterTitle(!chapter?.title || chapter.title === item.title + ' #' + number)
    setChapterStatus(chapter?.status || 'Taslak')
    setChapterPublishDate(chapter?.publishDate || '')
    setChapterCover(chapter?.cover ? [{ name: 'Mevcut kapak', src: chapter.cover }] : [])
    setChapterPages(chapter?.pages || [])
    setForm({ type: 'chapter', item, chapter })
    const request = pageRequest.current
    if (!chapter?.remote || chapter.pages) { setPageLoad('idle'); return }
    setPageLoad('loading')
    loadPreviewPages(chapter.id, chapter.remote).then(pages => {
      if (request !== pageRequest.current) return
      setChapterPages(pages)
      setPageLoad('idle')
    }).catch(() => { if (request === pageRequest.current) setPageLoad('error') })
  }

  const [savingSeries, setSavingSeries] = useState(false)
  async function saveSeries(event) {
    event.preventDefault()
    if (savingSeries) return
    setNotice('')
    const data = new FormData(event.currentTarget)
    const addChapter = event.nativeEvent.submitter?.value === 'chapter'
    const existing = form.item
    const item = {
      ...existing, id: existing?.id ?? demoId(), title: data.get('title').trim(),
      description: data.get('description'), status: data.get('status'), slug: data.get('slug'),
      format: data.get('format'), year: data.get('year'), category: data.get('category'), categoryName: data.get('category') === existing?.category ? existing?.categoryName : '',
      genres: data.getAll('genres'), authors: data.getAll('authors'), artists: data.getAll('artists'),
      featured: existing?.featured || false, createdAt: existing?.createdAt || new Date().toISOString(), chapters: existing?.chapters ?? [],
    }
    if (seriesPublication === 'planlandi' && !(Date.parse(data.get('seriesPublishDate')) > Date.now())) { setNotice('Planlamak için ileri bir tarih ve saat seç.'); return }
    item.publication = seriesPublication
    item.publishedAt = seriesPublication === 'planlandi' ? new Date(data.get('seriesPublishDate')).toISOString() : seriesPublication === 'yayinda' ? existing?.publishedAt || new Date().toISOString() : null
    if (!item.title) { setNotice('Seri adı zorunlu.'); return }
    item.cover = seriesCover[0]?.src
    item.background = seriesBanner[0]?.src
    if (production) {
      setSavingSeries(true)
      try {
        const upload = (image,prefix) => image?.file ? uploadAdminImage(image.file,{ bucket:prefix === 'hero' ? 'site' : 'kapaklar',prefix }) : Promise.resolve(image?.src || '')
        const slug = (item.slug?.trim() || normalizeArchiveText(item.title)).replace(/[^a-z0-9]+/gi,'-').replace(/^-+|-+$/g,'').toLowerCase()
        if (!slug) throw new Error('Geçerli bir adres kısaltması gir.')
        const category = catalog.Kategoriler.find(entry => entry.id === item.category)
        await requirePublishWorkspace()
        const cover = await upload(seriesCover[0],'seri')
        const banner = (item.background || '') !== (existing?.background || '') ? await upload(seriesBanner[0],'hero') : null
        const publication = seriesPublication
        const storedStatus = item.format === 'Tek Sayılık' ? 'Tek Sayılık' : ({'Devam Ediyor':'Devam Eden','Ara Verildi':'Askıya Alındı','Tamamlandı':'Tamamlandı'})[item.status] || existing?.storedStatus || 'Devam Eden'
        const { data: id, error } = await supabase.rpc('admin_save_series_v1',{
          p_id:existing?.id ?? null, p_authors:item.authors.map(yazar_id => ({yazar_id})), p_artists:item.artists.map(cizer_id => ({cizer_id})), p_banner:banner,
          p_series:{ baslik:item.title, slug, ozet:item.description, kapak_url:cover, kategori_id:item.category || null,
            kategori:category?.name || 'Çizgi Roman', tur:item.format === 'Tek Sayılık' ? 'tek' : 'seri', turler:item.genres,
            yil:item.year ? Number(item.year) : null, one_cikan:item.featured,
            durum:storedStatus, yayin_durumu:publication, yayin_tarihi:item.publishedAt, hero_slider:data.has('heroSlider') },
        })
        if (error || !id) throw new Error(error?.message || 'Seri kaydedilemedi.')
        Object.assign(item,{id:String(id),cover,slug,categoryName:category?.name || 'Çizgi Roman',background:banner ?? existing?.background, publication:publication ?? existing?.publication, storedStatus})
      } catch (error) { setNotice('Seri kaydedilemedi: ' + error.message); return }
      finally { setSavingSeries(false) }
    }
    if (production) await refreshSavedSlides()
    setSeries(previous => existing ? previous.map(entry => entry.id === item.id ? item : entry) : [...previous, item])
    if (addChapter) editChapter(item)
    else openSeries(item.id)
    setNotice(production ? 'Seri kaydedildi.' : 'Seri önizlemede kaydedildi.')
  }

  const [savingChapter, setSavingChapter] = useState(false)
  async function saveChapter(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (pageLoad !== 'idle' || savingChapter) return
    setNotice('')
    const { item, chapter } = form
    const number = Number(data.get('number'))
    if (item.chapters.some(entry => Number(entry.number) === number && entry.id !== chapter?.id)) {
      setNotice('Bu bölüm numarası zaten kullanılıyor.')
      return
    }
    const publishDate = chapterStatus === 'Planlandı' ? data.get('publishDate') : ''
    if (chapterStatus === 'Planlandı' && !(Date.parse(publishDate) > Date.now())) {
      setNotice('Planlamak için ileri bir tarih ve saat seç.')
      return
    }
    const next = {
      ...chapter, id: chapter?.id ?? demoId(), number,
      title: data.get('title'), publishDate,
      drive: chapter?.drive || '', download: data.get('pdf') || '', pdf: data.get('pdf'), cbr: data.get('cbr'),
      translator: data.get('translator'), lettering: data.get('lettering'), graphics: data.get('graphics'),
      status: chapterStatus, cover: chapterCover[0]?.src, pages: chapterPages,
    }
    let notification = null
    if (production) {
      if (item.publication === 'taslak' && chapterStatus !== 'Taslak') { setNotice('Önce seriyi yayımla. Bu bölümü şimdilik taslak olarak kaydedebilirsin.'); return }
      if (chapterPages.length > 300) { setNotice('Bir bölüm en fazla 300 sayfa içerebilir.'); return }
      if (!next.title?.trim()) { setNotice('Bölüm başlığı zorunlu.'); return }
      setSavingChapter(true)
      try {
        await requirePublishWorkspace()
        const publication = chapterStatus === 'Taslak' ? 'taslak' : chapterStatus === 'Planlandı' ? 'planlandi' : 'yayinda'
        const availableAt = publishDate ? new Date(publishDate).toISOString()
          : chapterStatus === 'Taslak' ? null : chapter?.status === 'Yayında' && chapter.publishedAt ? chapter.publishedAt : new Date().toISOString()
        const upload = (image, prefix) => image?.file ? uploadAdminImage(image.file, { bucket:'kapaklar', prefix }) : Promise.resolve(image?.src || '')
        const cover = await upload(chapterCover[0], 'bolum')
        const pages = []
        for (const image of chapterPages) pages.push(await upload(image,'sayfa'))
        const personId = name => teamProfiles.find(person => person.isim === name)?.id ?? null
        const { data: id, error } = await supabase.rpc('admin_save_chapter_v1', {
          p_id: chapter?.id ?? null,
          p_chapter: {
            seri_id:item.id, sayi:number, baslik:next.title.trim(), kapak_url:cover,
            drive_link:next.drive || null, indirme_link:next.download || next.pdf || null,
            pdf_indirme_link:next.pdf || next.download || null, cbr_indirme_link:next.cbr || null,
            cevirmen_id:personId(next.translator), balonlama_id:personId(next.lettering), grafik_id:personId(next.graphics),
            yayin_durumu:publication, yayin_tarihi:availableAt, hero_slider:data.has('heroSlider'),
          },
          p_pages: pages,
        })
        if (error || !id) throw new Error(error?.message || 'Bölüm kaydedilemedi.')
        Object.assign(next, { id:String(id), cover, publication, publishedAt: availableAt, remote:'admin', pages:pages.map((src,i) => ({ name:'Sayfa ' + (i+1),src })) })
        if (publication !== 'taslak' && (!chapter || chapter.status === 'Taslak')) {
          notification = notifyChapter(item, next, availableAt).catch(() => false)
        }
      } catch (error) {
        setNotice('Bölüm kaydedilemedi: ' + publishError(error))
        return
      } finally {
        setSavingChapter(false)
      }
    }
    if (production) await refreshSavedSlides()
    setSeries(previous => previous.map(entry => entry.id === item.id ? {
      ...entry, chapters: chapter ? entry.chapters.map(value => value.id === next.id ? next : value) : [...entry.chapters, next],
    } : entry))
    setForm(null)
    setNotice(production ? 'Bölüm kaydedildi.' : 'Bölüm önizlemede kaydedildi.')
    if (notification && !(await notification)) setNotice('Bölüm kaydedildi. Takipçi bildirimi gönderilemedi.')
  }

  async function refreshSavedSlides() {
    try { const data=await loadPreviewData({requireStaff:true}); setSlides(data.slides); setSavedSlides(data.slides) } catch { /* Saved content remains successful; reload can refresh the slider. */ }
  }

  function updateSlide(fields) {
    setSlides(previous => previous.map(item => item.id === slideId ? { ...item, ...fields } : item))
  }

  const slideDrag = useRef(null)
  const [slideWrite, setSlideWrite] = useState(null)
  const slideWriteLock = useRef(false)
  const [slideDeleteId, setSlideDeleteId] = useState(null)
  const savingSlides = slideWrite !== null

  async function persistSliderValues(values) {
    const { data: current, error: readError } = await supabase.from('site_ayarlari').select('deger,guncellendi_at').eq('anahtar','anasayfa_hero_slider').maybeSingle()
    if (readError) throw readError
    const previous = savedSlides.map(item => item.original).filter(Boolean)
    if (JSON.stringify(current?.deger ?? []) !== JSON.stringify(previous)) throw new Error('Slider başka bir oturumda değişti. Kaydetmeden önce paneli yenile.')
    const payload = { anahtar:'anasayfa_hero_slider', deger:values, guncellendi_at:new Date().toISOString() }
    const query = current
      ? supabase.from('site_ayarlari').update(payload).eq('anahtar',payload.anahtar)[current.guncellendi_at == null ? 'is' : 'eq']('guncellendi_at',current.guncellendi_at)
      : supabase.from('site_ayarlari').insert(payload)
    const { error } = await query.select('anahtar').single()
    if (error) throw error
  }

  async function saveSlides(event, mode = 'slide') {
    event?.preventDefault()
    if (slideWriteLock.current || (mode === 'slide' && !slide)) return
    slideWriteLock.current = true; setSlideWrite(mode)
    const selected = slide
    try {
      let selectedValue
      let selectedSaved
      if (mode === 'slide') {
        const upload = (file,url) => production && file ? uploadAdminImage(file,{bucket:'site',prefix:'hero'}) : Promise.resolve(url || '')
        selectedValue = {
          ...selected.original, id:selected.original?.id || String(selected.id),
          seri_id:selected.seriesId || null, baslik:selected.title, aciklama:selected.description || '', badge:selected.badge || '',
          buton1_metin:selected.action || '',buton1_link:selected.link || '',aktif:selected.live,
          kapak_url:await upload(selected.coverFile,selected.cover),arka_plan_url:await upload(selected.backgroundFile,selected.background),
          arka_plan_zoom:selected.zoom || 1,arka_plan_x:selected.x ?? 50,arka_plan_y:selected.y ?? 50,
        }
        selectedSaved = {...selected,original:selectedValue,cover:selectedValue.kapak_url,background:selectedValue.arka_plan_url,coverFile:null,backgroundFile:null}
      }
      const values = mode === 'order' ? sliderOrderValues(slides,savedSlides) : sliderEditValues(savedSlides,selected,selectedValue)
      if (production) await persistSliderValues(values)
      const nextSaved = values.map(value => {
        const source = selectedSaved && value === selectedValue ? selectedSaved
          : savedSlides.find(item => item.original === value || (value.id != null && String(item.original?.id) === String(value.id)))
        return {...source,original:value}
      })
      setSavedSlides(nextSaved)
      setSlides(previous => previous.map(item => mode === 'slide' && String(item.id) === String(selected.id) ? selectedSaved : item))
      setNotice(mode === 'order' ? 'Slayt sıralaması kaydedildi.' : 'Seçili slayt kaydedildi.')
    } catch(error) { setNotice('Slider kaydedilemedi: ' + error.message) }
    finally { slideWriteLock.current = false; setSlideWrite(null) }
  }

  async function deleteSlide(id) {
    if (slideWriteLock.current) return
    slideWriteLock.current = true; setSlideWrite('delete')
    try {
      const target = slides.find(item => String(item.id) === String(id))
      const nextSaved = savedSlides.filter(item => String(item.id) !== String(id))
      if (production && target?.original) await persistSliderValues(nextSaved.map(item => item.original))
      const remaining = slides.filter(item => String(item.id) !== String(id))
      setSavedSlides(nextSaved);setSlides(remaining)
      if (String(slideId) === String(id)) setSlideId(remaining[0]?.id ?? null)
      setSlideDeleteId(null);setNotice('Slayt silindi.')
    } catch(error) { setNotice('Slayt silinemedi: ' + error.message) }
    finally { slideWriteLock.current = false;setSlideWrite(null) }
  }

  function moveSlide(id, offset) {
    const index = slides.findIndex(item => item.id === id)
    if (index < 0 || index + offset < 0 || index + offset >= slides.length) return
    const next = [...slides]
    ;[next[index], next[index + offset]] = [next[index + offset], next[index]]
    setSlides(next)
  }

  function selectSlideSeries(id) {
    const item = series.find(value => String(value.id) === id)
    if (!item) return
    updateSlide({ seriesId: id, title: item.title, description: item.description || '', cover: item.cover,
      background: item.background || item.cover, link: item.slug ? '/seri/' + item.slug : '',
      category: catalog.Kategoriler.find(value => value.id === item.category)?.name || item.categoryName || '', status: item.status,
      badge: 'Öne Çıkan', action: 'İncele →', secondary: 'Tüm Seriler' })
  }

  const primary = (label, action) => <button type="button" className="kp-primary" onClick={action}><Plus size={18} />{label}</button>
  const metrics = [
    ['Seriler', series.length, BookOpen],
    ['Kullanıcılar', details?.profiles?.length, Users],
    ['Yorumlar', details?.comments?.length, MessageSquare],
    ['Planlananlar', pending.length, Clock],
    ['Görevler', production && taskSource !== 'ready' ? null : activeTasks.length, CheckSquare],
  ]
  const ui = { Field, Panel, Table, Tabs, Choice, SearchBox, Badge, matches }
  const [writing, setWriting] = useState(false)
  const writeLock = useRef(false)
  const [identity, setIdentity] = useState(null)
  const [activity, setActivity] = useState([])
  useEffect(() => {
    if (!production) return
    let active = true
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase.from('profiller').select('kullanici_adi,avatar_url,rol').eq('id', user.id).single()
      if (active) setIdentity(data)
      const {data: events,error} = await supabase.from('admin_activity').select('id,actor_name,entity,label,action,created_at').order('created_at',{ascending:false}).limit(6)
      const names={seriler:'Seri',bolumler:'Bölüm',admin_team_tasks:'Görev',profiller:'Kullanıcı',yorumlar:'Yorum',site_ayarlari:'Ayar',yazarlar:'Yazar',cizerler:'Çizer',kategoriler:'Kategori',turler:'Tür',unvan_tanimlari:'Unvan',ekip:'Ekip'}
      const actions={INSERT:'ekledi',UPDATE:'güncelledi',DELETE:'sildi'}
      const rows=(events || []).map(row => ({id:row.id,text:row.actor_name+' · '+(names[row.entity] || row.entity)+' · '+row.label+' · '+actions[row.action],date:row.created_at}))
      if (error) return
      if (active) setActivity(rows)
    }
    load()
    const timer = setInterval(load, 60000)
    return () => { active = false; clearInterval(timer) }
  }, [production])

  async function runWrite(action) {
    if (writeLock.current) return false
    writeLock.current = true
    setWriting(true)
    setNotice('')
    try {
      const result = await action()
      setNotice(production ? 'Değişiklik kaydedildi.' : 'Değişiklik önizlemede kaydedildi.')
      return result ?? true
    } catch (error) {
      setNotice(error?.message || 'İşlem kaydedilemedi.')
      return false
    } finally {
      setWriting(false)
      writeLock.current = false
    }
  }

  async function changeDetails(key, list, _, action) {
    return runWrite(async () => {
      let record
      if (production) {
        if (key === 'comments') await writeCommentRemoval(action.id)
        if (key === 'profiles') record = await writeProfile(action.id, action.patch)
        if (key === 'titles') record = await writeTitle(action.record, action.id)
      }
      const next = record ? list.map(item => item.id === (action.id || action.record?.id) ? { ...item, ...record } : item) : list
      setDetails(previous => ({ ...previous, [key]: next }))
    })
  }

  function saveSitePage(list, _, action) {
    return runWrite(async () => {
      const page = production ? await writePage(action.record, action.id) : action.record
      setSitePages(list.map(item => item.id === action.record.id ? page : item))
    })
  }

  function changeForum(action, payload, apply) {
    return runWrite(async () => {
      if (production) await writeForumAction(action, payload)
      setForum(apply)
      if (production) loadPreviewForum().then(value => { if (value) setForum(value) }).catch(() => {})
    })
  }

  function saveGeneralSettings(event) {
    event.preventDefault()
    return runWrite(async () => {
      if (!production) return
      if (page === 'settings') await writeSeo(settings)
      else {
        const values = Object.fromEntries(['instagram', 'twitter', 'discord', 'youtube', 'facebook'].map(key => [key, settings[key] || '']))
        await writeSetting('sosyal_medya', values)
      }
    })
  }

  function addCredit(type, entry) {
    return runWrite(async () => {
      const item = production ? await writeCatalog(type, entry) : entry
      setCatalog(previous => ({ ...previous, [type]: [...previous[type], item] }))
      return item
    })
  }

  const connected = source === 'real' || source === 'public'
  const avatarProfiles = new Map((details?.profiles || details?.publicProfiles || []).map(profile => [String(profile.id), profile.avatar_url]))
  const avatars = Object.fromEntries(teamProfiles.map(profile => [profile.isim, avatarProfiles.get(String(profile.profil_id)) || profile.avatar_url]))
  const heading = navigation.find(([key]) => key === page)[1]
  const fullEditor = ['series', 'chapter'].includes(formType)
  const editing = form?.item
  const chapter = form?.chapter
  const editorTitle = formType === 'series' ? (editing ? 'Seriyi Düzenle' : 'Yeni Seri')
    : chapter ? 'Bölümü Düzenle' : 'Bölüm Ekle'

  async function saveCatalog(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = data.get('name').trim()
    const { type, entry: editingEntry } = catalogEditor
    if (!name || catalog[type].some(item => matches(item.name, name) && item.name.length === name.length && item.id !== editingEntry?.id)) {
      setNotice('Benzersiz bir isim gir.')
      return
    }
    const saved = await runWrite(async () => {
      const file = data.get('cover')
      const icon = file?.size ? production
        ? await uploadAdminImage(file, { bucket: 'kategoriler', prefix: 'resim' })
        : await filePreview(file) : null
      const next = { id: editingEntry?.id ?? String(demoId()), name, cover: icon || editingEntry?.cover }
      const entry = production ? await writeCatalog(type, next, editingEntry?.id, icon) : next
      setCatalog(previous => ({
        ...previous, [type]: editingEntry ? previous[type].map(item => item.id === entry.id ? entry : item) : [...previous[type], entry],
      }))
    })
    if (saved) setCatalogEditor(null)
  }

  function creditNames(ids, type) {
    return catalog[type].filter(item => ids?.includes(item.id)).map(item => item.name).join(', ')
  }

  if (production && source !== 'real') return <main className="kp-main">{source === 'error' ? <p role="alert">Panel verileri yüklenemedi. <button type="button" onClick={() => window.location.reload()}>Tekrar Dene</button></p> : <p role="status">Panel verileri yükleniyor…</p>}</main>

  return <div className="kp">
    <aside className="kp-nav">
      <Image className="kp-logo" src="/demo/logo.png" width={532} height={175} alt="Konsey Comics" loading="eager" unoptimized />
      <nav aria-label="Yönetim menüsü">{navigationGroups.map(([group, entries]) => <div className="kp-nav-group" key={group}>
        <small>{group}</small>{entries.filter(([key]) => !production || key === 'home' || key === 'series' || key === 'scheduled' || (key === 'team' ? sections.tasks : sections[key])).map(([key, label, Icon]) => <button type="button" key={key} aria-current={key === page ? 'page' : undefined} onClick={() => go(key)}><Icon size={19} />{label}</button>)}
      </div>)}</nav>
      <div className="kp-profile kp-profile-account">
        <div className="kp-profile-identity">{identity?.avatar_url ? <Image src={identity.avatar_url} width={36} height={36} alt="" unoptimized /> : <UserCircle size={36} />}
          <span><strong>{identity?.kullanici_adi || (production ? 'Yönetici' : 'Yerel önizleme')}</strong>{identity?.rol && <small className="kp-profile-role">{roleLabel(identity.rol)}</small>}</span>
        </div>
        {production && <div className="kp-profile-actions"><Link className="kp-action-link" href="/"><ExternalLink size={15} />Siteye Dön</Link><button type="button" className="kp-danger" onClick={onExit}><LogOut size={15} />Çıkış</button></div>}
      </div>
    </aside>
    <main className="kp-main">
      {source === 'loading' && <p role="status">Admin oturumu kontrol ediliyor…</p>}
      {source === 'demo' && <p>Örnek veriler gösteriliyor. Gerçek kayıtlar için <a href="/admin">mevcut admin oturumunu</a> açıp bu ekranı yenile.</p>}
      {source === 'public' && <p>KonseyComics’in yayımlanmış kataloğu gösteriliyor. Düzenlemeler yalnızca önizlemede kalır.</p>}
      {source === 'error' && <p role="status">Gerçek kayıtlar yüklenemedi. Örnek veriler gösteriliyor. <button type="button" onClick={() => window.location.reload()}>Tekrar Dene</button></p>}
      {deleteTarget?.permanent ? <section className="kp-panel kp-delete-content" role="region" aria-label="Kalıcı silme onayı" tabIndex={-1} ref={deleteRegion}>
        <h2>Kalıcı Olarak Sil</h2><strong>{deleteTarget.title}</strong>
        <p>{deleteTarget.kind==='series'?'Seri ve bağlı tüm bölümleri':'Bölüm'}, sayfaları, okuma kayıtları ve bağlantılı kayıtları kalıcı olarak silinecek. Kullanılmayan görseller de temizlenecek. Bu işlem geri alınamaz.</p>
        <label>Onaylamak için içerik adını yaz<input value={purgeConfirmation} onChange={event=>setPurgeConfirmation(event.target.value)} autoComplete="off" /></label>
        <div className="kp-controls"><button type="button" className="kp-danger" disabled={contentBusy || purgeConfirmation!==deleteTarget.title} onClick={()=>permanentlyDeleteContent(deleteTarget)}>{contentBusy?'Siliniyor…':'Evet, Kalıcı Olarak Sil'}</button><button type="button" disabled={contentBusy} onClick={()=>{setDeleteTarget(null);setPurgeConfirmation('')}}>Vazgeç</button></div>
      </section> : deleteTarget && <section className="kp-panel kp-delete-content" role="region" aria-label="Silme onayı" tabIndex={-1} ref={deleteRegion}>
        <h2>{deleteTarget.chapter ? 'Bölümü Sil' : 'Seriyi Sil'}</h2>
        <strong>{deleteTarget.chapter?.title || deleteTarget.item.title}</strong>
        <p>{deleteTarget.chapter ? 'Bölüm siteden kaldırılacak.' : 'Seri ve bağlı '+deleteTarget.item.chapters.length+' bölüm siteden kaldırılacak.'} Kapaklar, sayfalar ve okuma kayıtları korunur. Çöp kutusundan geri yükleyebilirsin.</p>
        <div className="kp-controls"><button type="button" className="kp-danger" disabled={contentBusy} onClick={() => changeContentTrash(deleteTarget,'trash')}>{contentBusy?'Siliniyor…':'Çöp Kutusuna Taşı'}</button><button type="button" disabled={contentBusy} onClick={() => setDeleteTarget(null)}>Vazgeç</button></div>
      </section>}
      {fullEditor ? <>
        <button type="button" className="kp-link" onClick={() => setForm(null)}>← {editing ? editing.title : 'Seriler'}</button>
        <header className="kp-heading"><h1>{editorTitle}</h1>{formType === 'series' && <button type="submit" form="kp-series-form" value="save" className="kp-success" disabled={savingSeries}>Kaydet</button>}{((formType === 'series' && editing) || (formType === 'chapter' && chapter)) && <button type="button" className="kp-danger" disabled={contentBusy || savingSeries || savingChapter} onClick={() => setDeleteTarget({item:editing,chapter:formType==='chapter'?chapter:null})}><Trash2 size={16} />{formType==='chapter'?'Bölümü Sil':'Seriyi Sil'}</button>}</header>
        {notice && <p role="status">{notice}</p>}
        {formType === 'series' && <form id="kp-series-form" className="kp-form kp-editor" onSubmit={saveSeries}>
          <div className="kp-split equal">
            <Panel title="Seri Bilgileri">
              <SiteHero item={{ ...seriesText, cover: seriesCover[0]?.src, background: seriesBanner[0]?.src }} seriesPage />
              <Field label="Seri Adı" name="title" value={seriesText.title} onChange={event => setSeriesText({ ...seriesText, title: event.target.value })} required />
              <Field label="Adres Kısaltması" name="slug" defaultValue={editing?.slug} />
              <label>Özet<textarea name="description" rows="5" value={seriesText.description} onChange={event => setSeriesText({ ...seriesText, description: event.target.value })} /></label>
              <div className="kp-editor-grid">
                <Choice label="Eser Biçimi" name="format" initial={editing?.format} options={optionsFor(['Seri', 'Tek Sayılık'])} />
                <Field label="Yıl" name="year" type="number" min="1" defaultValue={editing?.year} />
                <Choice label="Kategori" name="category" initial={editing?.category ?? ''} options={[{ id: '', name: 'Kategori seç' }, ...catalog.Kategoriler]} />
                <Choice label="Durum" name="status" initial={seriesStatuses.includes(editing?.status) ? editing.status : 'Devam Ediyor'} options={optionsFor(seriesStatuses)} />
              </div>
              <Choice label="Türler" name="genres" initial={editing?.genres || []} options={catalog.Türler} multiple />
            </Panel>
            <div className="kp-stack">
              <Panel title="Yazarlar ve Çizerler">
                {[['Yazarlar', 'authors'], ['Çizerler', 'artists']].map(([type, name]) => <CreditField key={type} type={type} name={name} list={catalog[type]} initial={editing?.[name] || []} onAdd={entry => addCredit(type, entry)} />)}
              </Panel>
              <Panel title="Yayın">
                {editing?.publication === 'yayinda' ? <Badge value="Yayında" /> : <Choice label="Yayın Durumu" value={seriesPublication} onChange={setSeriesPublication} options={[{id:'taslak',name:'Taslak Kaydet'},{id:'planlandi',name:'Planla'},{id:'yayinda',name:'Şimdi Paylaş'}]} />}
                {seriesPublication === 'planlandi' && <Field label="Seri Yayın Tarihi ve Saati" name="seriesPublishDate" type="datetime-local" defaultValue={editing?.publishedAt ? new Date(Date.parse(editing.publishedAt)-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16) : ''} required />}
              </Panel>
              <Panel title="Seri Sayfası">
                <ImageUpload label="Dikey Kapak Yükle" images={seriesCover} onChange={setSeriesCover} />
                <ImageUpload label="Seri Sayfası Bannerı Yükle" images={seriesBanner} onChange={setSeriesBanner} wide />
                <label className="kp-check"><input name="heroSlider" type="checkbox" /> Hero Slider’a ekle</label>
              </Panel>
            </div>
          </div>
          <div className="kp-controls"><button type="submit" className="kp-primary" value="save" disabled={savingSeries}>{savingSeries ? 'Kaydediliyor…' : 'Kaydet'}</button>{!editing && <button type="submit" value="chapter" disabled={savingSeries}>Kaydet ve İlk Bölümü Ekle</button>}</div>
        </form>}
        {formType === 'chapter' && <form className="kp-form kp-editor" onSubmit={saveChapter}>
          <button type="submit" className="kp-success kp-save" disabled={pageLoad !== 'idle' || savingChapter}>{savingChapter ? 'Kaydediliyor…' : chapter?.status === 'Yayında' ? 'Kaydet' : chapterStatus === 'Planlandı' ? 'Yayını Planla' : chapterStatus === 'Yayında' ? 'Şimdi Paylaş' : 'Taslak Kaydet'}</button>
          <div className="kp-split equal">
            <Panel title={editing.title}>
              <div className="kp-chapter-heading-fields">
                <Field label="Bölüm Numarası" name="number" type="number" min="1" required value={chapterNumber} onChange={event => {
                  setChapterNumber(event.target.value)
                  if (autoChapterTitle) setChapterTitle(editing.title + ' #' + event.target.value)
                }} />
                <Field label="Bölüm Başlığı" name="title" value={chapterTitle} required onChange={event => { setChapterTitle(event.target.value); setAutoChapterTitle(false) }} />
              </div>
              <div className="kp-chapter-cover-credits">
                <ImageUpload label="Bölüm Kapağı Yükle" images={chapterCover} onChange={setChapterCover} />
                <div className="kp-stack">{[['translator', 'Çevirmen'], ['lettering', 'Balonlama'], ['graphics', 'Grafik']].map(([key, label]) => <Choice key={key} name={key} label={label} initial={chapter?.[key] || ''} options={[{ id: '', name: 'Seç' }, ...optionsFor(people)]} />)}</div>
              </div>
            </Panel>
            <Panel title="Yayın ve Bağlantılar">
              {production && editing.publication === 'taslak' && <p>Seri taslakta. Bölümü yayımlamadan veya planlamadan önce seriyi yayımla.</p>}
              {chapter?.status === 'Yayında' ? <div><strong>Yayın Durumu</strong><Badge value="Yayında" /></div> : <Choice label="Yayın Durumu" name="status" value={chapterStatus} onChange={setChapterStatus} options={[{ id: 'Taslak', name: 'Taslak Kaydet' }, { id: 'Planlandı', name: 'Planla' }, { id: 'Yayında', name: 'Şimdi Paylaş' }]} />}
              {!chapter && editing.publication === 'planlandi' && Date.parse(editing.publishedAt)>Date.now() && <button type="button" onClick={() => {
                setChapterStatus('Planlandı'); const date=new Date(editing.publishedAt); setChapterPublishDate(new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16))
              }}>Seriyle Aynı Zamanda Yayımla</button>}
              {chapterStatus === 'Planlandı' && <Field label="Yayın Tarihi ve Saati" name="publishDate" type="datetime-local" value={chapterPublishDate} onChange={event => setChapterPublishDate(event.target.value)} required />}
              <label className="kp-check"><input name="heroSlider" type="checkbox" /> Hero Slider’a ekle</label>
              {[['pdf', 'PDF Bağlantısı'], ['cbr', 'CBR Bağlantısı']].map(([key, label]) => <Field key={key} label={label} name={key} type="url" defaultValue={chapter?.[key]} />)}
            </Panel>
          </div>
          <Panel title="Bölüm Sayfaları">
              {pageLoad === 'idle' && <ImageUpload label="Bölüm Sayfalarını Yükle" images={chapterPages} onChange={setChapterPages} multiple />}
              {pageLoad === 'loading' && <p role="status">Mevcut bölüm sayfaları yükleniyor…</p>}
              {pageLoad === 'error' && <button type="button" onClick={() => editChapter(editing, chapter)}>Sayfalar yüklenemedi · Tekrar dene</button>}
          </Panel>
          <button type="submit" className="kp-primary kp-save" disabled={pageLoad !== 'idle' || savingChapter}>{savingChapter ? 'Kaydediliyor…' : chapter?.status === 'Yayında' ? 'Kaydet' : chapterStatus === 'Planlandı' ? 'Yayını Planla' : chapterStatus === 'Yayında' ? 'Şimdi Paylaş' : 'Taslak Kaydet'}</button>
        </form>}
      </> : <>
      <header className="kp-heading"><h1>{current ? current.title : heading}</h1>
        {(page === 'home' || (page === 'series' && !current)) && primary('Yeni Seri', () => editSeries())}
        {page === 'team' && (!production || (tab === 'Görevler' && taskSource === 'ready')) && primary(tab === 'Görevler' ? 'Görev Ata' : 'Üye Ekle', () => tab === 'Görevler' ? setTaskEditor({}) : setForm({ type: 'person' }))}
      </header>
      {page === 'home' && <>
        <div className="kp-metrics kp-home-metrics">{metrics.map(([label, number, Icon], i) => <div className="kp-metric" key={label}><i className={'metric-' + i}><Icon size={26} /></i><div>{label}<strong>{number == null ? '—' : number.toLocaleString('tr-TR')}</strong></div></div>)}</div>
        <div className="kp-split">
          <Panel title="Planlananlar"><Table headers={['Kapak', 'Seri Adı', 'Bölüm', 'Planlanan Yayın', 'İşlem']} rows={pending.map(({ item, chapter }) => ({ id: item.id + ':' + chapter.id, cells: [
            <div key="cover" className="kp-thumb"><Picture src={chapter.cover || item.cover} /></div>, item.title,
            chapter.isSeries ? 'Seri' : 'Bölüm ' + chapter.number, new Date(chapter.publishDate).toLocaleString('tr-TR'),
            <button key="edit" type="button" onClick={() => chapter.isSeries ? editSeries(item) : editChapter(item, chapter)}>Planlamayı Düzenle</button>,
          ] }))} /></Panel>
          {(!production || sections.homepage) && <Panel title="Hero Slider">{homepageSlide ? <SiteHero item={homepageSlide} /> : <p>Yayında slayt yok.</p>}<button className="kp-primary kp-wide" type="button" onClick={() => go('homepage')}><Images size={17} /> Slider’ı Düzenle</button></Panel>}
        </div>
        <div className="kp-split equal">
          <Panel title="Ekip ve İş Takibi">{production && taskSource !== 'ready' ? <p>Görevler yüklenemedi.</p> : <Table headers={['İş', 'Sorumlu', 'Aşama']} rows={activeTasks.slice(0, 3).map(task => ({ id: task.id, cells: [series.find(item => item.id === task.seriesId)?.title + ' · Bölüm ' + task.chapter, task.person, <Badge key="stage" value={task.stage} />] }))} />}</Panel>
          <Panel title="Son Hareketler"><ul className="kp-activity">{activity.map(row => <li key={row.id}>{row.text}<small>{new Date(row.date).toLocaleString('tr-TR')}</small></li>)}</ul>{!activity.length && <p>Henüz hareket bulunamadı.</p>}</Panel>
        </div>
      </>}
      {page === 'scheduled' && <>          <Panel title="Planlananlar"><Table headers={['Kapak', 'Seri Adı', 'Bölüm', 'Planlanan Yayın', 'İşlem']} rows={pending.map(({ item, chapter }) => ({ id: item.id + ':' + chapter.id, cells: [
            <div key="cover" className="kp-thumb"><Picture src={chapter.cover || item.cover} /></div>, item.title,
            chapter.isSeries ? 'Seri' : 'Bölüm ' + chapter.number, new Date(chapter.publishDate).toLocaleString('tr-TR'),
            <button key="edit" type="button" onClick={() => chapter.isSeries ? editSeries(item) : editChapter(item, chapter)}>Planlamayı Düzenle</button>,
          ] }))} /></Panel></>}
      {page === 'homepage' && <>
        <div className="kp-split kp-slider-layout">
          <section className="kp-panel kp-slider-list">
            <strong>Site Önizlemesi</strong>
            <SiteHero item={slide} onPosition={updateSlide} />
            <ul className="kp-slide-rows" aria-label="Slayt sırası">{slides.map((item, index) => <li key={item.id} draggable={!savingSlides} onDragStart={event => { slideDrag.current = item.id; event.dataTransfer.setData('text/plain', String(item.id)) }} onDragOver={event => event.preventDefault()} onDrop={event => {
              event.preventDefault()
              const from = slides.findIndex(value => value.id === slideDrag.current)
              if (from < 0) return
              const next = [...slides]; const [moved] = next.splice(from, 1); next.splice(index, 0, moved); setSlides(next); slideDrag.current = null
            }}>
              <button type="button" className="kp-slide-select" aria-pressed={item.id === slideId} onClick={() => setSlideId(item.id)}>
                <Picture src={item.background || item.cover} wide /><span><strong>{item.title}</strong><Badge value={item.original ? slidePublicationStatus(item,previewTime) : 'Taslak'} /></span>
              </button>
              <div className="kp-order-actions">
                <button type="button" aria-label={item.title + ' yukarı taşı'} disabled={index === 0 || savingSlides} onClick={() => moveSlide(item.id, -1)}><ArrowUp size={16} /></button>
                <button type="button" aria-label={item.title + ' aşağı taşı'} disabled={index === slides.length - 1 || savingSlides} onClick={() => moveSlide(item.id, 1)}><ArrowDown size={16} /></button>
                <button type="button" className="kp-danger" aria-label={item.title + ' slaytını sil'} disabled={savingSlides} onClick={() => setSlideDeleteId(item.id)}><Trash2 size={16} /></button>
              </div>
              {slideDeleteId === item.id && <div className="kp-slider-delete"><span>Bu slayt silinsin mi?</span><button type="button" className="kp-danger" disabled={savingSlides} onClick={() => deleteSlide(item.id)}>{slideWrite === 'delete' ? 'Siliniyor…' : 'Silmeyi Onayla'}</button><button type="button" disabled={savingSlides} onClick={() => setSlideDeleteId(null)}>Vazgeç</button></div>}
            </li>)}</ul>
            <button type="button" className="kp-success kp-slider-button" disabled={savingSlides} onClick={() => saveSlides(null,'order')}>{slideWrite === 'order' ? 'Sıralama Kaydediliyor…' : 'Sıralamayı Kaydet'}</button>
            <button type="button" className="kp-success kp-slider-button" disabled={savingSlides} onClick={() => {
              const id = demoId()
              setSlides(previous => [...previous, { id, title: 'Yeni slayt', link: '', live: false }])
              setSlideId(id)
            }}><Plus size={18} /> Slayt Ekle</button>
          </section>
          {slide && <form className="kp-panel kp-form kp-slider-edit" onSubmit={saveSlides}><h2>Seçili Slaytı Düzenle</h2><fieldset className="kp-slider-fields" disabled={savingSlides}>
            <Choice label="Seri Seç" value={String(slide.seriesId || '')} options={series.map(item => ({ id: String(item.id), name: item.title }))} onChange={selectSlideSeries} searchable />
            <Field label="Başlık" value={slide.title || ''} onChange={event => updateSlide({ title: event.target.value })} required />
            <label>Açıklama<textarea value={slide.description || ''} rows="3" onChange={event => updateSlide({ description: event.target.value })} /></label>
            <div className="kp-editor-grid">
              <Field label="Rozet" value={slide.badge || ''} onChange={event => updateSlide({ badge: event.target.value })} />
              <Field label="Düğme Metni" value={slide.action || ''} onChange={event => updateSlide({ action: event.target.value })} />
            </div>
            <Field label="Kategori Etiketi" value={slide.category || ''} onChange={event => updateSlide({category:event.target.value})} />
            <label>Banner Yakınlığı<input type="range" min="1" max="2.5" step="0.05" value={slide.zoom || 1} onChange={event => updateSlide({zoom:Number(event.target.value)})} /></label>
            <button type="button" onClick={() => updateSlide({zoom:1,x:50,y:50})}>Banner Konumunu Sıfırla</button>
            <Field label="Bağlantı" value={slide.link || ''} onChange={event => updateSlide({ link: event.target.value })} />
            <ImageUpload label="Slayt Kapağını Değiştir" images={slide.cover ? [{ name: 'Kapak', src: slide.cover, file:slide.coverFile }] : []} onChange={images => updateSlide({ cover: images[0]?.src,coverFile:images[0]?.file })} />
            <ImageUpload label="Slayt Bannerını Değiştir" images={slide.background ? [{ name: 'Banner', src: slide.background, file:slide.backgroundFile }] : []} onChange={images => updateSlide({ background: images[0]?.src,backgroundFile:images[0]?.file })} wide />
            <div className="kp-slider-publication"><strong>Yayın Durumu</strong><Badge value={slide.original ? slidePublicationStatus(slide,previewTime) : 'Taslak'} />
              {slide.original?.baslangic_tarihi && <small>Yayın: {new Date(slide.original.baslangic_tarihi).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</small>}
            </div>
            <label className="kp-check"><input type="checkbox" checked={slide.live} disabled={savingSlides || Boolean(slide.original?.cop_kutusu_id)} onChange={event => updateSlide({ live: event.target.checked })} /> Slayt Etkin</label>
            {slidePublicationStatus(slide,previewTime) === 'Planlandı' && <small>Etkin slayt, planlanan yayın saatinde sitede görünür.</small>}
            <button type="submit" className="kp-success kp-slider-button" disabled={savingSlides}>{slideWrite === 'slide' ? 'Kaydediliyor…' : 'Kaydet'}</button></fieldset>
          </form>}
        </div>
      </>}
      {['credits', 'taxonomy'].includes(page) && <div className="kp-catalog-grid">
        {(page === 'credits' ? ['Yazarlar', 'Çizerler'] : ['Türler', 'Kategoriler']).map(type => <Panel title={type} key={type}>
          <div className="kp-controls">{primary('Yeni ' + catalogNames[type], () => setCatalogEditor({ type }))}</div>
          {catalogEditor?.type === type && <form key={catalogEditor.entry?.id || 'new'} className="kp-form kp-inline-add" onSubmit={saveCatalog}>
            <Field label={catalogNames[type] + ' Adı'} name="name" defaultValue={catalogEditor.entry?.name} required />
            {type === 'Kategoriler' && <Field label="Kategori İkonu" name="cover" type="file" accept="image/*" />}
            <div className="kp-controls"><button type="submit" disabled={writing} className="kp-primary">Kaydet</button><button type="button" onClick={() => setCatalogEditor(null)}>Vazgeç</button></div>
          </form>}
          <Table headers={['İsim', 'İşlem']} rows={catalog[type].map(entry => ({ id: entry.id, cells: [<span key="name" className="kp-inline-identity">{type === 'Kategoriler' && entry.cover && <Image src={entry.cover} width={28} height={28} unoptimized alt="" />}{entry.name}</span>, <button key="edit" type="button" onClick={() => setCatalogEditor({ type, entry })}>Düzenle</button>] }))} />
        </Panel>)}
      </div>}
      {page === 'series' && !current && <>
        <Tabs values={['Seriler','Çöp Kutusu']} value={trashView?'Çöp Kutusu':'Seriler'} onChange={value=>{setTrashView(value==='Çöp Kutusu');setDeleteTarget(null)}} />
        {trashView && <Panel title="Çöp Kutusu">
          {production && trashLoad==='loading' && <p role="status">Çöp kutusu yükleniyor…</p>}
          {production && trashLoad==='error' && <p role="alert">Çöp kutusu yüklenemedi. Sayfayı yenileyip tekrar dene.</p>}
          <Table headers={['Kapak','İçerik','Tür','Silinme Tarihi','İşlem']} rows={trashRecords.map(record=>({id:record.kind+record.id,cells:[<div key="cover" className="kp-thumb"><Picture src={record.cover} /></div>,<div key="name"><strong>{record.title}</strong>{record.kind==='series' && <small>{record.chapter_count} bölüm ile birlikte</small>}</div>,record.kind==='series'?'Seri':'Bölüm',new Date(record.deleted_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}),<div key="actions" className="kp-controls"><button type="button" className="kp-success" disabled={contentBusy} onClick={()=>changeContentTrash(record,'restore')}>Geri Yükle</button><button type="button" className="kp-danger" disabled={contentBusy} onClick={()=>{setPurgeConfirmation('');setDeleteTarget({...record,permanent:true})}}><Trash2 size={15} />Kalıcı Sil</button></div>]}))} />
        </Panel>}
        {!trashView && <>
        <div className="kp-category-totals" aria-label="Kategoriye göre seri sayıları">
          <button type="button" className="kp-metric kp-category-total" aria-pressed={!categoryFilter} onClick={() => setCategoryFilter('')}>
            <i className="metric-0"><Layers size={22} /></i><div>Toplam Seri<strong>{series.length.toLocaleString('tr-TR')}</strong>{source === 'public' && <small>Yayımlanmış katalog</small>}</div>
          </button>
          {libraryCategories.map(item => <button type="button" className="kp-metric kp-category-total" key={item.id} aria-pressed={categoryFilter === item.id} onClick={() => setCategoryFilter(categoryFilter === item.id ? '' : item.id)}>
            {item.cover ? <span className="kp-category-art"><Image src={item.cover} width={58} height={44} alt="" unoptimized /></span> : <i className="metric-1"><Tag size={20} /></i>}
            <div>{item.name}<strong>{item.count.toLocaleString('tr-TR')}</strong></div>
          </button>)}
        </div>
        <div className="kp-controls"><SearchBox label="Seri ara" value={query} onChange={setQuery} /><Filter label="Seri sıralaması" value={seriesSort} onChange={setSeriesSort} options={['Yeni → Eski', 'Eski → Yeni', 'En Çok Görüntülenen', 'A → Z']} /><Filter label="Seri durumu" value={status} onChange={setStatus} options={['Tümü', 'Taslak', 'Planlandı', ...new Set(series.map(item => item.status))]} /></div>
        <div className="kp-library">{librarySeries.map(item => <button className="kp-card" type="button" key={item.id} onClick={() => openSeries(item.id)}><Picture src={item.cover} /><strong>{item.title}</strong><small>{item.chapters.length} bölüm</small><span className="kp-card-reads"><Eye size={15} />{(item.reads || 0).toLocaleString('tr-TR')} görüntülenme</span><span className="kp-card-badges"><Badge value={item.status} />{item.publication && item.publication !== 'yayinda' && <Badge value={item.publication === 'taslak' ? 'Taslak' : 'Planlandı'} />}</span></button>)}</div>
        {!librarySeries.length && <p>Bu filtrelerle eşleşen seri yok.</p>}
        </>}
      </>}
      {page === 'series' && current && <>
        <button type="button" className="kp-link" onClick={() => go('series')}>← Serilere dön</button>
        <div className="kp-series-intro">
          {(current.background || current.cover) && <Image className="kp-hero-background" src={current.background || current.cover} width={900} height={380} alt="" unoptimized />}<Picture src={current.cover} /><div><Badge value={current.status} /><p>{current.description}</p>
          {current.authors?.length > 0 && <small>Yazar: {creditNames(current.authors, 'Yazarlar')}</small>}
          {current.artists?.length > 0 && <small>Çizer: {creditNames(current.artists, 'Çizerler')}</small>}
          <div className="kp-controls kp-series-manage"><button className="kp-primary kp-series-edit" type="button" onClick={() => editSeries(current)}>Seriyi Düzenle</button><button className="kp-danger" type="button" disabled={contentBusy} onClick={() => setDeleteTarget({item:current})}><Trash2 size={16} />Seriyi Sil</button></div>
        </div></div>
        <div className="kp-heading"><h2>Bölümler ({current.chapters.length})</h2><button type="button" className="kp-primary" onClick={() => editChapter(current)}><Plus size={18} />Bölüm Ekle</button></div>
          <div className="kp-controls"><SearchBox label="Bölüm ara" value={query} onChange={setQuery} /><Filter label="Bölüm durumu" value={status} onChange={setStatus} options={['Tümü', 'Taslak', 'Yayında', 'Planlandı']} /><Filter label="Sıralama" value={sort} onChange={setSort} options={['Yeni → Eski', 'Eski → Yeni', 'En Çok Görüntülenen']} /></div>
          <Tabs values={['Tümü', 'Taslaklar', 'Planlananlar']} value={{ Tümü: 'Tümü', Taslak: 'Taslaklar', Planlandı: 'Planlananlar' }[status]} onChange={next => setStatus({ Tümü: 'Tümü', Taslaklar: 'Taslak', Planlananlar: 'Planlandı' }[next])} />
          {!current.chapters.length && <p>İlk bölümü eklemek için yukarıdaki Bölüm Ekle düğmesini kullan.</p>}
          <div className="kp-library">{current.chapters.filter(chapter => matches('Bölüm ' + chapter.number, query) && (status === 'Tümü' || chapter.status === status)).sort((a, b) => sort === 'En Çok Görüntülenen' ? (b.reads || 0)-(a.reads || 0) || b.number-a.number : sort === 'Yeni → Eski' ? b.number - a.number : a.number - b.number).map(chapter => <article className="kp-card" key={chapter.id}><Picture src={chapter.cover || current.cover} /><strong>Bölüm {chapter.number}</strong>{chapter.title && <small>{chapter.title}</small>}<span className="kp-card-reads"><Eye size={15} />{(chapter.reads || 0).toLocaleString('tr-TR')} görüntülenme</span><Badge value={chapter.status} /><div className="kp-controls kp-chapter-actions"><button type="button" onClick={() => editChapter(current, chapter)}>Düzenle</button><button type="button" className="kp-danger" disabled={contentBusy} onClick={() => setDeleteTarget({item:current,chapter})}><Trash2 size={15} />Sil</button></div></article>)}</div>
      </>}
      {page === 'team' && <>
        <Tabs values={!production || sections.team ? ['Görevler', 'Ekip Üyeleri'] : ['Görevler']} value={tab} onChange={value => { setTab(value); setTaskEditor(null) }} />
        {tab === 'Görevler' ? <>
          {production && taskSource !== 'ready' && <p role="status">{taskSource === 'loading' ? 'Görevler yükleniyor…' : 'Görev tablosuna erişilemiyor. Supabase geçişini kontrol edin.'}</p>}
          {taskEditor && <TaskEditor key={taskEditor.task?.id ?? 'new'} task={taskEditor.task} series={series}
            people={peopleOptions} team={production ? teamProfiles : null} saving={savingTask} onClose={() => setTaskEditor(null)} onSave={storeTask} />}
          {tasks.some(task => task.example) && <p>Örnek kartlar gerçek seri kapaklarını kullanır. Görevler ve atamalar örnektir.</p>}
          <div className="kp-board">{stages.map((stage, index) => {
            const items = tasks.filter(task => task.stage === stage)
            return <section className="kp-panel kp-task-column" data-stage={index} key={stage}>
              <div className="kp-heading"><h2>{stage}</h2><span className="kp-task-count">{items.length}</span></div>
              {items.map(task => {
                const item = series.find(entry => entry.id === task.seriesId)
                const chapter = item?.chapters.find(entry => Number(entry.number) === Number(task.chapter))
                return <article key={task.id} className="kp-task-card">
                  <div className="kp-task-cover"><Picture src={chapter?.cover || item?.cover} /></div>
                  <div className="kp-task-copy">
                    <small>{item?.title} · Bölüm {task.chapter}</small>
                    <h3>{task.title}</h3>
                    {!chapter && <small>Bölüm henüz eklenmedi</small>}
                  </div>
                  <div className="kp-task-meta">
                    <TaskPerson name={task.person} avatars={avatars} />
                    {task.due && <span className="kp-task-date"><CalendarDays size={14} /><time dateTime={task.due}>{new Date(task.due + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</time></span>}
                    <button type="button" aria-label={task.title + ' düzenle'} onClick={() => setTaskEditor({ task })}>Düzenle</button>
                  </div>
                </article>
              })}
              {!items.length && <p>Bu aşamada görev yok.</p>}
            </section>
          })}</div>
        </> : <Panel title="Ekip Üyeleri"><Table headers={['Üye', 'Açık Görev']} rows={peopleOptions.map(person => ({ id: person, cells: [<TaskPerson key="person" name={person} avatars={avatars} />, activeTasks.filter(task => task.person === person).length] }))} /></Panel>}
      </>}
      {page === 'community' && <>
        <Tabs values={['Konular', 'Bildirimler', 'İşlem Geçmişi']} value={forumTab} onChange={setForumTab} />
        <Panel title={forumTab}>
          {!forum ? <p>Forum yönetim verileri için admin oturumu gerekiyor. <a href="/topluluk">Konsey Planet’e Git</a></p> :
            forumTab === 'Konular' ? <>
              <SearchBox label="Konu ara" value={query} onChange={setQuery} />
              <Table headers={['Konu', 'Kategori', 'Durum', 'İşlemler']} rows={forum.topics.filter(item => matches(item.baslik, query)).map(item => ({ id: item.id, cells: [
                item.baslik, item.kategori, <Badge key="status" value={item.kilitli ? 'Kilitlendi' : item.aktif ? 'Yayında' : 'Gizli'} />,
                <div key="actions" className="kp-controls"><a className="kp-action-link" href={'/topluluk/konu/' + encodeURIComponent(item.slug)} target="_blank" rel="noreferrer">Konuyu Aç</a>
                  {[[item.kilitli ? 'Kilidi Aç' : 'Kilitle', 'kilitli'], [item.aktif ? 'Gizle' : 'Geri Aç', 'aktif']].map(([label, key]) => <button key={key} type="button" disabled={writing} onClick={() => changeForum(key === 'kilitli' ? item.kilitli ? 'unlock' : 'lock' : item.aktif ? 'hide' : 'restore',
                    { konuId: item.id }, previous => ({ ...previous, topics: previous.topics.map(topic => topic.id === item.id ? { ...topic, [key]: !topic[key] } : topic) }))}>{label}</button>)}
                </div>,
              ] }))} />
            </> : forumTab === 'Bildirimler' ?
              <Table headers={['Konu', 'Neden', 'Durum', 'İşlem']} rows={forum.reports.map(report => ({ id: report.id, cells: [
                forum.reportTopics.find(item => item.id === report.konu_id)?.baslik || 'Forum içeriği', report.neden, report.durum,
                <button key="action" type="button" disabled={writing} onClick={() => changeForum('report_resolve', { reportId: report.id },
                  previous => ({ ...previous, reports: previous.reports.map(item => item.id === report.id ? { ...item, durum: 'cozuldu' } : item) }))}>Çözüldü</button>,
              ] }))} /> :
              <Table headers={['İşlem', 'Tarih']} rows={forum.logs.map(item => ({ id: item.id, cells: [item.eylem, new Date(item.created_at).toLocaleString('tr-TR')] }))} />}
        </Panel>
      </>}
      {page === 'comments' && <CommentsPage isPublic={source === 'public'} records={details?.comments} profiles={details?.profiles || details?.publicProfiles || []} series={series} busy={writing} onChange={(...args) => changeDetails('comments', ...args)} ui={ui} />}
      {page === 'users' && <UsersPage profiles={details?.profiles} production={production} busy={writing} onChange={(...args) => changeDetails('profiles', ...args)} ui={ui} />}
      {page === 'titles' && <TitlesPage records={details?.titles} unlocks={details?.unlocks} profiles={details?.profiles} series={series} busy={writing} onChange={(...args) => changeDetails('titles', ...args)} ui={ui} />}
      {page === 'stats' && <Statistics series={series} categories={catalog.Kategoriler} data={details} ui={ui} />}
      {page === 'reads' && <ReadingReport series={series} data={details} ui={ui} />}
      {page === 'pages' && <PagesPage pages={sitePages} production={production} busy={writing} onChange={saveSitePage} ui={ui} />}
      {['settings', 'social'].includes(page) && <div className={page === 'settings' ? 'kp-split equal' : ''}>
        <Panel title={page === 'settings' ? 'SEO Ayarları' : 'Sosyal Medya Hesapları'}>
          <form className="kp-form" onSubmit={saveGeneralSettings}>
            {(page === 'settings' ? [['title', 'Site Başlığı'], ['description', 'Meta Açıklaması']] : [['instagram', 'Instagram'], ['twitter', 'Twitter / X'], ['discord', 'Discord'], ['youtube', 'YouTube'], ['facebook', 'Facebook']]).map(([key, label]) => <Field key={key} label={label} type={page === 'social' ? 'url' : 'text'} value={settings[key] || ''} onChange={event => setSettings({ ...settings, [key]: event.target.value })} />)}
            <button className="kp-primary kp-save" type="submit" disabled={writing}>Kaydet</button>
          </form>
        </Panel>
        {page === 'settings' && <Panel title="Arama Sonucu Önizlemesi"><p>www.konseycomics.com</p><h3 className="kp-result">{settings.title}</h3><p>{settings.description}</p></Panel>}
      </div>}
      </>}
    </main>

    {formType === 'person' && <dialog ref={dialog} className="kp-dialog" aria-labelledby="kp-form-title" onCancel={() => setForm(null)}><div className="kp-panel"><header className="kp-heading"><h2 id="kp-form-title">Ekip Üyesi Ekle</h2><button type="button" aria-label="Kapat" onClick={() => setForm(null)}><X size={18} /></button></header>
      {form.type === 'person' && <form className="kp-form" onSubmit={event => { event.preventDefault(); const person = new FormData(event.currentTarget).get('name').trim(); if (!person || people.includes(person)) { setNotice('Farklı bir ekip üyesi adı gir.'); return }; setPeople([...people, person]); setForm(null); setNotice('Ekip üyesi önizlemeye eklendi.') }}><Field label="Ad" name="name" required autoFocus /><button className="kp-primary" type="submit">Üyeyi Kaydet</button></form>}
      {notice && <p role="status">{notice}</p>}
    </div></dialog>}
    {notice && !form && <div className="kp-toast" role="status">{notice}<button type="button" aria-label="Bildirimi kapat" onClick={() => setNotice('')}><X size={16} /></button></div>}
  </div>
}
