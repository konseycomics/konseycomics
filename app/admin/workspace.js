'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpRight, BarChart3, BookOpen, CalendarDays, House, Layers, LayoutList, LogOut, PanelLeftClose, PanelLeftOpen, Settings2, Upload } from 'lucide-react'

const icons = { panel: House, yayin: Upload, seriler: BookOpen, bolumler: Layers, takvim: CalendarDays, istatistik: BarChart3 }
const defaults = ['yayin', 'seriler', 'bolumler']

export function AdminNavigation({ items, active, onSelect, onExit }) {
  const [collapsed, setCollapsed] = useState(false)
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose
  return <aside className="workspace-sidebar" data-collapsed={collapsed}>
    <div className="workspace-brand"><strong>Konsey Comics</strong><button type="button" aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Toggle size={20} /></button></div>
    <nav aria-label="Yönetim">
      {[{key:'panel',label:'Ana Sayfa'}, ...items].map(({ key, label }) => {
        const Icon = icons[key] || LayoutList
        return <button key={key} type="button" title={label} aria-label={label} aria-current={active === key ? 'page' : undefined} onClick={() => onSelect(key)}><Icon size={19} /><span>{label}</span></button>
      })}
    </nav>
    <footer><Link href="/" title="Siteye Dön" aria-label="Siteye Dön"><ArrowUpRight size={19} /><span>Siteye Dön</span></Link><button type="button" className="workspace-exit" title="Çıkış" aria-label="Çıkış" onClick={onExit}><LogOut size={19} /><span>Çıkış</span></button></footer>
  </aside>
}

export function AdminHome({ db, userId, items, onSelect, initialLists = null }) {
  const key = 'konsey-admin-shortcuts:' + userId
  const [shortcuts, setShortcuts] = useState(defaults)
  const [editing, setEditing] = useState(false)
  const [lists, setLists] = useState(initialLists)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (Array.isArray(saved)) setShortcuts(saved)
    } catch {}
  }, [key])
  useEffect(() => {
    if (!db) return
    let active = true
    const chapters = () => db.from('bolumler').select('id,sayi,baslik,yayin_tarihi,seriler(baslik)')
    Promise.all([
      chapters().eq('yayin_durumu','planlandi').gt('yayin_tarihi',new Date().toISOString()).order('yayin_tarihi').limit(6),
      chapters().order('created_at',{ascending:false}).limit(6),
    ]).then(result => { if (active) setLists(result) }).catch(() => {
      if (active) setLists([{ error: true }, { error: true }])
    })
    return () => { active = false }
  }, [db])
  const selected = [...new Set(shortcuts)].filter(id => items.some(item => item.key === id))
  function save(next) {
    setShortcuts(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch {}
  }
  function move(index, direction) {
    const next = [...selected]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    save(next)
  }
  return <div className="workspace-home">
    <h1>Yönetim Paneli</h1>
    <section className="workspace-quickbar">
      <div className="workspace-heading"><h2>Hızlı İşlemler</h2><button type="button" onClick={() => setEditing(!editing)}><Settings2 size={17} /> {editing ? 'Bitti' : 'Düzenle'}</button></div>
      {editing ? <div className="workspace-settings">
        {selected.map((id,index) => <div key={id}><span>{items.find(item => item.key === id).label}</span><button type="button" aria-label="Yukarı taşı" disabled={!index} onClick={() => move(index,-1)}><ArrowUp size={17} /></button><button type="button" aria-label="Aşağı taşı" disabled={index === selected.length-1} onClick={() => move(index,1)}><ArrowDown size={17} /></button><button type="button" onClick={() => save(selected.filter(item => item !== id))}>Kaldır</button></div>)}
        <select aria-label="Kısayol ekle" value="" onChange={event => { if (event.target.value) save([...selected,event.target.value]) }}><option value="">Kısayol Ekle</option>{items.filter(item => !selected.includes(item.key)).map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
      </div> : <div className="workspace-shortcuts">{selected.map(id => {
        const Icon = icons[id] || LayoutList
        return <button type="button" key={id} onClick={() => onSelect(id)}><Icon size={20} />{items.find(item => item.key === id).label}<ArrowUpRight size={17} /></button>
      })}{selected.length === 0 && <button type="button" onClick={() => setEditing(true)}>Kısayol Ekle</button>}</div>}
    </section>
    <div className="workspace-lists">
      {['Planlanan Yayınlar','Son Eklenen Bölümler'].map((title,index) => <section key={title}>
        <div className="workspace-heading"><h2>{title}</h2>{items.some(item => item.key === 'bolumler') && <button type="button" onClick={() => onSelect('bolumler')}>Bölümler <ArrowUpRight size={16} /></button>}</div>
        {!lists ? <p role="status">Yükleniyor…</p> : lists[index].error ? <p role="alert">Bölümler yüklenemedi.</p> : lists[index].data.length === 0 ? <p>{index === 0 ? 'Planlanan yayın yok.' : 'Henüz bölüm eklenmedi.'}</p> : <ul>{lists[index].data.map(chapter => <li key={chapter.id}><div><strong>{chapter.seriler?.baslik || chapter.baslik}</strong><span>{chapter.seriler?.baslik ? chapter.baslik : ''}</span></div><span>#{chapter.sayi}{index === 0 && chapter.yayin_tarihi ? ' · ' + new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(new Date(chapter.yayin_tarihi)) : ''}</span></li>)}</ul>}
      </section>)}
    </div>
  </div>
}
