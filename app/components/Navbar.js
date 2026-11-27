'use client'
import { canAccessPanel } from '../lib/roles'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { supabase } from '../lib/supabase'
import BildirimZili from './BildirimZili'
import { Users } from 'lucide-react'

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [kullanici, setKullanici] = useState(null)
  const [profileResult, setProfil] = useState(null)
  const pathname = usePathname()
  const forumModu = pathname.startsWith('/forum')

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setKullanici(session?.user || null)
    })

    return () => subscription.unsubscribe()
  }, [])

  const userId = kullanici?.id
  const profil = profileResult?.id === userId ? profileResult?.data : null
  useEffect(() => {
    if (!userId) return
    let active = true
    supabase.from('profiller').select('kullanici_adi, avatar_url, rol, askiya_alindi')
      .eq('id', userId).single()
      .then(({ data }) => { if (active) setProfil({ id: userId, data }) })
    return () => { active = false }
  }, [userId])

  async function handleCikis() {
    await supabase.auth.signOut()
    window.location.assign('/')
  }

  const linkler = [
    { label: 'Seriler', href: '/seriler' },
    { label: 'Yerli Eserler', href: '/yerli-eserler', featured: true, flag: true },
    { label: 'Hakkımızda & Ekip', href: '/hakkimizda' },
    { label: 'İletişim', href: '/iletisim' },
  ]

  return (
    <>
      <header style={{ position: 'sticky', top: 0, zIndex: 100 }}>
      <nav style={{ background: '#000', borderBottom: '1px solid #121212' }}>
        <div className="site-shell" style={{ height: '90px', display: 'flex', alignItems: 'center', gap: '20px' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
            <Image src="/demo/logo.png" alt="Konsey Comics" width={164} height={60} priority style={{ height: '60px', width: 'auto', display: 'block' }} />
          </Link>

          <ul style={{ display: 'flex', gap: '4px', listStyle: 'none', flex: 1, margin: 0, padding: 0 }} className="desktop-nav">
            {linkler.map(item => (
              <li key={item.href} style={{ display: 'flex', alignItems: 'center' }}>
                <Link href={item.href} style={{ height: item.featured ? '34px' : 'auto', fontSize: '14px', fontWeight: item.featured ? 800 : 500, color: item.featured ? '#fff' : '#d7d7d2', textDecoration: 'none', padding: item.featured ? '0 12px' : '8px 12px', borderRadius: item.featured ? '6px' : '10px', display: item.featured ? 'inline-flex' : 'block', alignItems: 'center', background: item.featured ? '#c4121c' : 'transparent', letterSpacing: '0.1px', whiteSpace: 'nowrap' }}
                  onMouseEnter={e => { e.currentTarget.style.background = item.featured ? '#e01b27' : '#141414'; e.currentTarget.style.color = '#fff' }}
                  onMouseLeave={e => { e.currentTarget.style.background = item.featured ? '#c4121c' : 'transparent'; e.currentTarget.style.color = item.featured ? '#fff' : '#d7d7d2' }}
                >{item.flag && <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, marginRight: '7px', fontSize: '17px', lineHeight: 1 }}>🇹🇷</span>}<span style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 1 }}>{item.label}</span></Link>
              </li>
            ))}
          </ul>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }}>
          <Link href="/forum" className="desktop-only" style={{ height: '38px', display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '0 14px', border: `1px solid ${forumModu ? '#e0b74c' : '#59491f'}`, borderRadius: '8px', background: forumModu ? '#e0b74c' : '#18140b', color: forumModu ? '#0b0b0b' : '#e0b74c', fontSize: '13px', fontWeight: 800, textDecoration: 'none', boxShadow: '0 8px 24px rgba(224,183,76,.10)' }}><Users size={16} /> Foruma Git</Link>
          {kullanici && profil ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} className="desktop-only">
              {canAccessPanel(profil.rol) && profil.askiya_alindi !== true && (
                <Link href="/admin" style={{ fontSize: '12px', padding: '6px 10px', background: '#111', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                  Admin
                </Link>
              )}
              <BildirimZili kullaniciId={kullanici.id} />
              <Link href={`/profil/${profil.kullanici_adi}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', padding: '6px 12px', borderRadius: '10px', background: '#111', border: '1px solid #222' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#222', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#fff', fontWeight: 700 }}>
                  {profil.avatar_url ? <img src={profil.avatar_url} alt={profil.kullanici_adi || 'Profil avatar'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : profil.kullanici_adi[0].toUpperCase()}
                </div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#f5f5f3' }}>{profil.kullanici_adi}</span>
              </Link>
              <button onClick={handleCikis} style={{ fontSize: '12px', padding: '7px 12px', background: 'none', border: '1px solid #222', borderRadius: '10px', cursor: 'pointer', fontFamily: 'inherit', color: '#d7d7d2' }}>
                Çıkış
              </button>
            </div>
          ) : kullanici ? (
            <span className="desktop-only" role="status">{profileResult?.id === userId ? 'Profil yüklenemedi' : 'Profil yükleniyor…'}</span>
          ) : (
            <Link href="/giris" className="desktop-only" style={{ height: '38px', padding: '0 16px', background: '#fff', color: '#111', border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none', display: 'flex', alignItems: 'center' }}>
              Giriş Yap
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="hamburger"
            aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            style={{ display: 'none', background: 'none', border: 'none', cursor: 'pointer', padding: '6px', flexDirection: 'column', gap: '5px' }}
          >
            <span style={{ display: 'block', width: '24px', height: '2px', background: '#f5f5f3', borderRadius: '2px', transition: 'all 0.2s', transform: menuOpen ? 'rotate(45deg) translate(5px, 5px)' : 'none' }} />
            <span style={{ display: 'block', width: '24px', height: '2px', background: '#f5f5f3', borderRadius: '2px', opacity: menuOpen ? 0 : 1 }} />
            <span style={{ display: 'block', width: '24px', height: '2px', background: '#f5f5f3', borderRadius: '2px', transition: 'all 0.2s', transform: menuOpen ? 'rotate(-45deg) translate(5px, -5px)' : 'none' }} />
          </button>
        </div>
        </div>
      </nav>
      </header>

      {menuOpen && (
        <div id="mobile-navigation" style={{ position: 'fixed', top: '124px', left: 0, right: 0, background: '#000', borderBottom: '1px solid #121212', padding: '12px 0', zIndex: 99, maxHeight: 'calc(100vh - 124px)', overflowY: 'auto' }}>
          {linkler.map(item => (
            <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} style={{ display: 'block', margin: item.featured ? '8px 24px' : 0, padding: item.featured ? '12px 14px' : '12px 24px', fontSize: '15px', fontWeight: item.featured ? 800 : 500, color: '#f5f5f3', background: item.featured ? '#c4121c' : 'transparent', borderRadius: item.featured ? '6px' : 0, textDecoration: 'none', borderBottom: item.featured ? 'none' : '1px solid #121212' }}>
              {item.flag && <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', marginRight: '7px', fontSize: '17px', lineHeight: 1, verticalAlign: 'middle' }}>🇹🇷</span>}<span style={{ verticalAlign: 'middle' }}>{item.label}</span>
            </Link>
          ))}
          <Link href="/forum" onClick={() => setMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', margin: '12px 24px 4px', padding: '12px', background: '#e0b74c', color: '#0b0b0b', borderRadius: '8px', fontSize: '14px', fontWeight: 900, textDecoration: 'none' }}><Users size={17} /> Foruma Git</Link>
          <div style={{ padding: '12px 24px' }}>
            {kullanici && profil ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <Link href={`/profil/${profil.kullanici_adi}`} onClick={() => setMenuOpen(false)} style={{ padding: '11px', background: '#111', border: '1px solid #222', borderRadius: '10px', fontSize: '14px', fontWeight: 500, color: '#f5f5f3', textDecoration: 'none', textAlign: 'center', display: 'block' }}>
                  Profilim
                </Link>
                <button onClick={() => { handleCikis(); setMenuOpen(false) }} style={{ padding: '11px', background: 'none', border: '1px solid #222', borderRadius: '10px', fontSize: '14px', fontWeight: 500, color: '#d7d7d2', cursor: 'pointer', fontFamily: 'inherit' }}>
                  Çıkış Yap
                </button>
              </div>
            ) : kullanici ? (
              <span role="status">{profileResult?.id === userId ? 'Profil yüklenemedi' : 'Profil yükleniyor…'}</span>
            ) : (
              <Link href="/giris" onClick={() => setMenuOpen(false)} style={{ display: 'block', padding: '11px', background: '#fff', color: '#111', borderRadius: '10px', fontSize: '14px', fontWeight: 600, textDecoration: 'none', textAlign: 'center' }}>
                Giriş Yap
              </Link>
            )}
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 768px) {
          .desktop-nav { display: none !important; }
          .desktop-only { display: none !important; }
          .hamburger { display: flex !important; }
        }
      `}</style>
    </>
  )
}
