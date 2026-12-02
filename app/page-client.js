'use client'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import Footer from './components/Footer'
import Link from 'next/link'
import { isRecentlyAddedSeries } from './lib/seriesBadges'
import { relativeTime } from './lib/relativeTime'
import { supabase } from './lib/supabase'
import { publicBrowser } from './lib/publicBrowser'
import { loadLiveHome } from './lib/liveCatalog'
import { ArrowRight, BookOpen, Eye, MessageSquare, Pin, Users } from 'lucide-react'

const SERI_TURLERI = [
  {
    key: 'Marvel',
    title: 'Marvel',
    subtitle: 'Sokak seviyesinden kozmik savaşlara uzanan dev evren',
    accent: '#d62828',
    glow: 'radial-gradient(circle at top left, rgba(214,40,40,0.52), transparent 58%)',
    image: '/demo/marvel.jpg',
    href: '/seriler?filtre=Marvel',
    large: true,
  },
  {
    key: 'DC',
    title: 'DC',
    subtitle: 'Gotik şehirlerden tanrılar savaşına uzanan efsaneler',
    accent: '#2563eb',
    glow: 'radial-gradient(circle at top right, rgba(37,99,235,0.5), transparent 60%)',
    image: '/demo/dc.jpg',
    href: '/seriler?filtre=DC',
    large: true,
  },
  {
    key: 'Bağımsız',
    title: 'Bağımsız',
    subtitle: 'Cesur anlatılar ve farklı sesler',
    accent: '#f97316',
    glow: 'radial-gradient(circle at top left, rgba(249,115,22,0.42), transparent 60%)',
    image: '/demo/indie.jpg',
    href: '/seriler?filtre=Bağımsız',
    large: false,
  },
]

function formatCount(value) {
  const count = Number(value || 0)
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace('.0', '')}M`
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace('.0', '')}B`
  return `${count}`
}

function normalizeCategory(value) {
  return String(value || '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function hasCategoryMatch(seri, matchers = []) {
  const kategoriIsmi = normalizeCategory(seri.kategoriler?.isim)
  return matchers.some(match => kategoriIsmi === normalizeCategory(match))
}

function SeriKart({ seri }) {
  const [hover, setHover] = useState(false)
  return (
    <Link href={`/seri/${seri.slug}`} style={{ textDecoration: 'none' }}>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{ transition: 'transform 0.2s', transform: hover ? 'translateY(-5px)' : 'none', cursor: 'pointer' }}
      >
        <div style={{
          position: 'relative', aspectRatio: '2/3', borderRadius: '10px',
          overflow: 'hidden', marginBottom: '10px', background: '#111',
        }}>
          {seri.kapak_url
            ? <Image src={seri.kapak_url} alt={seri.baslik} fill sizes="(max-width: 640px) 45vw, (max-width: 960px) 30vw, 270px" style={{ objectFit: 'cover', transition: 'transform 0.3s', transform: hover ? 'scale(1.04)' : 'scale(1)' }} />
            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontSize: '16px', color: '#fff', padding: '12px', textAlign: 'center', lineHeight: 1.2 }}>{seri.baslik}</div>
          }
          {seri.one_cikan && (
            <div style={{ position: 'absolute', top: '8px', left: '8px', background: '#f59e0b', color: '#fff', fontSize: '9px', fontWeight: 700, padding: '2px 7px', borderRadius: '4px', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
              ⭐
            </div>
          )}
          {seri.durum === 'Devam Eden' && (
            <div style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(22,163,74,0.9)', color: '#fff', fontSize: '9px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px' }}>
              Devam
            </div>
          )}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(transparent 60%, rgba(0,0,0,0.4) 100%)', opacity: hover ? 1 : 0, transition: 'opacity 0.2s' }} />
        </div>
        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)', marginBottom: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {seri.baslik}
        </div>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: 500 }}>
          {seri.kategoriler?.isim || '—'}
        </div>
      </div>
    </Link>
  )
}

function PopulerSeriKart({ seri, sira }) {
  const [hover, setHover] = useState(false)
  const rating = Number(seri.ortalama_puan || 0)
  const yeniSeri = isRecentlyAddedSeries(seri.created_at)
  const goruntulenme = Number(seri.goruntuleme_sayisi || 0)
  const statusColor = seri.durum === 'Devam Eden'
    ? '#16a34a'
    : seri.durum === 'Tamamlandı'
      ? '#2563eb'
      : '#f59e0b'
  const rankTheme = sira === 1
    ? {
        border: 'rgba(247,215,116,0.65)',
        glow: '0 20px 44px rgba(247,215,116,0.12)',
        ribbon: 'linear-gradient(180deg, #f7d774 0%, #d4a72c 100%)',
        ribbonText: '#111',
      }
    : sira === 2
      ? {
          border: 'rgba(217,222,230,0.55)',
          glow: '0 18px 38px rgba(217,222,230,0.08)',
          ribbon: 'linear-gradient(180deg, #d9dee6 0%, #8e97a5 100%)',
          ribbonText: '#111',
        }
      : sira === 3
        ? {
            border: 'rgba(216,165,122,0.55)',
            glow: '0 18px 38px rgba(216,165,122,0.08)',
            ribbon: 'linear-gradient(180deg, #f2a85d 0%, #c96a20 100%)',
            ribbonText: '#111',
          }
        : {
            border: 'rgba(255,255,255,0.12)',
            glow: '0 14px 30px rgba(0,0,0,0.12)',
            ribbon: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.08) 100%)',
            ribbonText: '#fff',
          }

  return (
    <Link href={`/seri/${seri.slug}`} style={{ textDecoration: 'none' }}>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: 'relative',
          transition: 'transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease',
          transform: hover ? 'translateY(-5px)' : 'none',
          cursor: 'pointer',
          borderRadius: '18px',
          padding: '10px',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.035), rgba(255,255,255,0.015))',
          border: `1px solid ${hover ? rankTheme.border : 'rgba(255,255,255,0.08)'}`,
          boxShadow: hover ? rankTheme.glow : '0 12px 26px rgba(0,0,0,0.14)',
        }}
      >
        <div style={{
          position: 'relative', aspectRatio: '2/3', borderRadius: '14px',
          overflow: 'hidden', marginBottom: '12px', background: '#111',
          boxShadow: hover ? '0 18px 34px rgba(0,0,0,0.18)' : '0 10px 24px rgba(0,0,0,0.08)',
        }}>
          {seri.kapak_url
            ? <Image src={seri.kapak_url} alt={seri.baslik} fill sizes="(max-width: 640px) 45vw, (max-width: 960px) 30vw, 270px" style={{ objectFit: 'cover', transform: hover ? 'scale(1.04)' : 'scale(1)', transition: 'transform 0.3s ease' }} />
            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontSize: '22px', color: '#fff', textAlign: 'center', padding: '16px' }}>{seri.baslik}</div>
          }

          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, transparent 54%)' }} />

          <div style={{
            position: 'absolute',
            top: '0',
            left: '12px',
            width: '38px',
            height: '64px',
            background: rankTheme.ribbon,
            color: rankTheme.ribbonText,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '10px',
            fontSize: '20px',
            fontWeight: 900,
            lineHeight: 1,
            clipPath: 'polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)',
            boxShadow: '0 12px 20px rgba(0,0,0,0.24)',
          }}>
            {sira}
          </div>

          <div style={{ position: 'absolute', top: '10px', right: '10px', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ background: 'rgba(17,17,16,0.86)', color: '#fff', fontSize: '10px', fontWeight: 800, padding: '5px 8px', borderRadius: '999px', backdropFilter: 'blur(6px)' }}>
              #{sira}
            </span>
          </div>

          <div style={{ position: 'absolute', right: '10px', bottom: '10px', left: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {yeniSeri && (
              <span style={{ background: 'rgba(255,92,32,0.92)', color: '#fff', fontSize: '10px', fontWeight: 800, padding: '5px 8px', borderRadius: '999px', backdropFilter: 'blur(6px)', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                Yeni Seri
              </span>
            )}
            <span style={{ background: 'rgba(17,17,16,0.86)', color: '#fff', fontSize: '10px', fontWeight: 700, padding: '5px 8px', borderRadius: '999px', backdropFilter: 'blur(6px)' }}>
              {rating > 0 ? `${rating.toFixed(1)}/10` : 'Puansız'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', marginBottom: '5px' }}>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text)', lineHeight: 1.25 }}>
            {seri.baslik}
          </div>
          <span style={{
            flexShrink: 0,
            background: `${statusColor}15`,
            color: statusColor,
            border: `1px solid ${statusColor}30`,
            fontSize: '10px',
            fontWeight: 700,
            padding: '4px 8px',
            borderRadius: '999px'
          }}>
            {seri.durum || 'Bilinmiyor'}
          </span>
        </div>

        <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: 600, marginBottom: '8px' }}>
          {seri.kategoriler?.isim || 'Arşiv'}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '2px' }}>
            {[1, 2, 3, 4, 5].map(star => (
              <span key={star} style={{ fontSize: '13px', color: rating >= star * 2 ? '#f59e0b' : '#ddd7cc' }}>
                ★
              </span>
            ))}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-light)', fontWeight: 700 }}>
              {formatCount(goruntulenme)} görüntülenme
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {seri.puan_sayisi || 0} oy
            </div>
          </div>
        </div>
      </div>
    </Link>
  )
}

function BolumKart({ bolum, now }) {
  const [hover, setHover] = useState(false)
  const seri = bolum.seriler
  if (!seri) return null
  const cover = bolum.kapak_url || seri.kapak_url
  return (
    <Link href={`/oku/${seri.slug}/${bolum.sayi}`} style={{ display: 'block', width: '100%', minWidth: 0, textDecoration: 'none' }}>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{ width: '100%', minWidth: 0, cursor: 'pointer' }}
      >
        <div style={{
          position: 'relative', aspectRatio: '2/3', borderRadius: '10px',
          overflow: 'hidden', marginBottom: '8px', background: '#111'
        }}>
          {cover
            ? <Image src={cover} alt={seri.baslik} fill sizes="(max-width: 640px) 45vw, (max-width: 960px) 30vw, 220px" style={{ objectFit: 'cover', transition: 'transform 0.3s', transform: hover ? 'scale(1.05)' : 'scale(1)' }} />
            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '11px', color: '#666', textAlign: 'center', padding: '8px' }}>{seri.baslik}</span>
              </div>
          }
          <div style={{
            position: 'absolute', top: '8px', left: '8px',
            background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(4px)',
            color: '#fff', fontSize: '9px', fontWeight: 700,
            padding: '3px 8px', borderRadius: '4px',
            textTransform: 'uppercase', letterSpacing: '0.6px'
          }}>
            BÖLÜM {bolum.sayi}
          </div>
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(transparent, rgba(0,0,0,0.65))' }} />
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {seri.baslik}
        </div>
        <div style={{ fontSize: '11px', color: 'var(--text-light)', fontWeight: 500 }}>
          {relativeTime(bolum.created_at, now)}
        </div>
      </div>
    </Link>
  )
}

function LoadingGrid({ count = 8, className = 'grid-4' }) {
  return (
    <div className={className}>
      {[...Array(count)].map((_, i) => (
        <div key={i}>
          <div style={{ aspectRatio: '2/3', borderRadius: '10px', background: 'var(--border)', marginBottom: '10px', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div style={{ height: '13px', background: 'var(--border)', borderRadius: '4px', marginBottom: '5px' }} />
          <div style={{ height: '11px', background: 'var(--border)', borderRadius: '4px', width: '55%' }} />
        </div>
      ))}
    </div>
  )
}

function ShowcaseCard({ title, subtitle, image, large = false, accent = '#f5f5f3', glow, count = 0, minHeight }) {
  const [hover, setHover] = useState(false)

  return (
    <article
      className={`showcase-card${large ? ' is-large' : ''}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        minHeight: minHeight || (large ? '320px' : '240px'),
        padding: 0,
        borderRadius: '24px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        background: `linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02)), ${glow || 'transparent'}, #090909`,
        boxShadow: hover ? `0 26px 60px ${accent}26` : '0 18px 40px rgba(0,0,0,0.18)',
        textAlign: 'left',
        transform: hover ? 'translateY(-4px)' : 'translateY(0)',
        transition: 'transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease',
      }}
    >
      {image && (
        <Image
          src={image}
          alt={title}
          fill
          sizes={large ? '(max-width: 640px) 100vw, (max-width: 960px) 100vw, 50vw' : '(max-width: 640px) 100vw, (max-width: 960px) 33vw, 34vw'}
          style={{
            objectFit: 'cover',
            opacity: 0.4,
            transform: hover ? 'scale(1.03)' : 'scale(1)',
            transition: 'transform 0.3s ease'
          }}
        />
      )}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.82) 100%)' }} />
      <div style={{ position: 'absolute', inset: 'auto auto 0 0', width: '100%', height: '65%', background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 100%)' }} />

      <div style={{ position: 'relative', zIndex: 1, height: '100%', padding: large ? '24px' : '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: '8px',
            padding: large ? '10px 14px' : '8px 12px',
            borderRadius: '999px',
            border: `1px solid ${accent}55`,
            background: 'rgba(6,6,6,0.6)',
            backdropFilter: 'blur(10px)',
            color: '#fff'
          }}>
            <span style={{ fontSize: large ? '24px' : '20px', fontWeight: 800, lineHeight: 1 }}>
              {count}
            </span>
            <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1.2px', textTransform: 'uppercase', color: '#d0d0cb' }}>
              Seri
            </span>
          </span>
        </div>

        <div>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: accent, boxShadow: `0 0 20px ${accent}`, marginBottom: '14px' }} />
          <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: large ? 'clamp(48px, 5vw, 72px)' : 'clamp(34px, 4vw, 48px)', lineHeight: 0.92, textTransform: 'uppercase', marginBottom: '10px' }}>
            {title}
          </div>
          <div style={{ maxWidth: '34ch', color: '#c8c8c3', fontSize: large ? '14px' : '13px', lineHeight: 1.55 }}>
            {subtitle}
          </div>
        </div>
      </div>
    </article>
  )
}

function CategoryBlock({ title, subtitle, image, href, large = false, accent = '#f5f5f3', glow, count = 0 }) {
  const [hover, setHover] = useState(false)

  return (
    <Link href={href} style={{ textDecoration: 'none' }}>
      <article
        className={`category-block${large ? ' is-large' : ''}`}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: 'relative',
          minHeight: large ? '420px' : '200px',
          overflow: 'hidden',
          borderRadius: '24px',
          border: '1px solid rgba(255,255,255,0.1)',
          background: `linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02)), ${glow || 'transparent'}, #090909`,
          boxShadow: hover ? `0 26px 60px ${accent}26` : '0 18px 40px rgba(0,0,0,0.18)',
          transform: hover ? 'translateY(-4px)' : 'translateY(0)',
          transition: 'transform 0.22s ease, box-shadow 0.22s ease'
        }}
      >
        {image && (
          <Image
            src={image}
            alt={title}
            fill
            sizes={large ? '(max-width: 960px) 100vw, 60vw' : '(max-width: 640px) 100vw, (max-width: 960px) 50vw, 40vw'}
            style={{
              objectFit: 'cover',
              opacity: large ? 0.42 : 0.36,
              transform: hover ? 'scale(1.03)' : 'scale(1)',
              transition: 'transform 0.3s ease'
            }}
          />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.74) 58%, rgba(0,0,0,0.92) 100%)' }} />

        <div style={{ position: 'absolute', top: large ? '22px' : '18px', right: large ? '22px' : '18px', zIndex: 1 }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: '8px',
            padding: large ? '10px 14px' : '8px 12px',
            borderRadius: '999px',
            border: `1px solid ${accent}55`,
            background: 'rgba(20,20,18,0.9)',
            backdropFilter: 'blur(10px)',
            color: '#fff'
          }}>
            <span style={{ fontSize: large ? '24px' : '20px', fontWeight: 800, lineHeight: 1 }}>
              {count}
            </span>
            <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1.2px', textTransform: 'uppercase', color: '#d0d0cb' }}>
              Seri
            </span>
          </span>
        </div>

        <div style={{ position: 'absolute', left: large ? '22px' : '20px', right: large ? '22px' : '20px', bottom: large ? '24px' : '20px', zIndex: 1 }}>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: accent, boxShadow: `0 0 20px ${accent}`, marginBottom: '14px' }} />
          <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: large ? 'clamp(48px, 5vw, 72px)' : 'clamp(32px, 4vw, 44px)', lineHeight: 0.92, textTransform: 'uppercase', marginBottom: '10px' }}>
            {title}
          </div>
          <div style={{ maxWidth: large ? '34ch' : '28ch', color: '#c8c8c3', fontSize: large ? '14px' : '12px', lineHeight: 1.55 }}>
            {subtitle}
          </div>
        </div>
      </article>
    </Link>
  )
}

function TurKart({ tur, count }) {
  return (
    <Link href={tur.href || '/seriler'} style={{ display: 'block', textDecoration: 'none' }}>
      <ShowcaseCard
        title={tur.title}
        subtitle={tur.subtitle}
        image={tur.image}
        large={tur.large}
        accent={tur.accent}
        glow={tur.glow}
        count={count}
      />
    </Link>
  )
}

function LiderlikTablosu({ liderlik = {} }) {
  const [liveLeaderboard, setLiveLeaderboard] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/public/leaderboard', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Leaderboard unavailable')
        return response.json()
      })
      .then(data => { if (Array.isArray(data.tum)) setLiveLeaderboard(data) })
      .catch(() => { /* Retain the existing ranking if a refresh is unavailable. */ })
    return () => controller.abort()
  }, [])
  const tumZamanlarListesi = (liveLeaderboard || liderlik)?.tum || []
  const birinci = tumZamanlarListesi[0] || null
  const digerleri = Array.from({ length: 4 }, (_, index) => tumZamanlarListesi[index + 1] || null)
  const cerceveMap = {
    0: 'linear-gradient(135deg, #f7d774, #d4a72c)',
    1: 'linear-gradient(135deg, #d9dee6, #8e97a5)',
    2: 'linear-gradient(135deg, #d8a57a, #8c5a35)',
  }

  return (
    <section className="site-section" style={{ marginTop: 'var(--section-gap)' }}>
      <div style={{
        padding: '26px',
        borderRadius: '30px',
        border: '1px solid rgba(255,255,255,0.09)',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.015))',
        boxShadow: '0 20px 48px rgba(0,0,0,0.2)',
      }}>
        <div className="home-section-heading" style={{ textAlign: 'center', marginBottom: '22px' }}>
          <h2 style={{ margin: 0, color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(38px, 5vw, 60px)', lineHeight: 0.95, textTransform: 'uppercase' }}>
            En İyi Okuyucular
          </h2>
          <p className="home-section-kicker" style={{ margin: '10px 0 0', color: '#b8b8b2', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1.4px' }}>
            Tüm zamanların en iyi okuyucuları
          </p>
        </div>

        <div style={{
          marginBottom: '22px',
          color: '#d4d4cf',
          fontSize: '13px',
          lineHeight: 1.7,
          textAlign: 'center',
        }}>
          Tüm zamanların en iyi okuyucuları burada yer alır. En çok okuyan isimler vitrine çıkar ve özel ödüller kazanır.
        </div>

        <div className="leaderboard-single-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 0.92fr) minmax(360px, 1.08fr)', gap: '18px' }}>
          <article style={{
            padding: '24px',
            borderRadius: '28px',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))',
            border: '1px solid rgba(255,255,255,0.08)',
            minHeight: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '999px', background: 'rgba(247,215,116,0.12)', border: '1px solid rgba(247,215,116,0.28)', color: '#f7d774', fontSize: '11px', fontWeight: 800, letterSpacing: '0.9px', textTransform: 'uppercase', marginBottom: '18px' }}>
                Zirvedeki Okuyucu
              </div>
              <div style={{ color: '#fff', fontSize: '24px', fontWeight: 900, marginBottom: '8px', lineHeight: 1.15 }}>
                Tüm Zamanların En İyi Okuyucusu
              </div>
            </div>

            {birinci ? (
              <Link href={birinci.kullanici_adi ? `/profil/${birinci.kullanici_adi}` : '#'} style={{ textDecoration: 'none', marginTop: '26px' }}>
                <div style={{
                  borderRadius: '24px',
                  padding: '22px',
                  background: 'radial-gradient(circle at top, rgba(247,215,116,0.18), transparent 55%), rgba(255,255,255,0.04)',
                  border: '1px solid rgba(247,215,116,0.24)',
                  boxShadow: '0 18px 40px rgba(0,0,0,0.24)',
                }}>
                  <div style={{ color: '#f7d774', fontSize: '12px', fontWeight: 900, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '18px' }}>
                    #1 Zirve
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '18px' }}>
                    <div style={{
                      width: '88px',
                      height: '88px',
                      borderRadius: '50%',
                      padding: '3px',
                      background: cerceveMap[0],
                      boxShadow: '0 0 28px rgba(247,215,116,0.16)',
                    }}>
                      <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', background: '#111', border: '2px solid rgba(255,255,255,0.12)' }}>
                        {birinci.avatar_url
                          ? <img src={birinci.avatar_url} alt={birinci.kullanici_adi} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#fff', fontSize: '30px', fontWeight: 900 }}>{birinci.kullanici_adi?.[0]?.toUpperCase() || ''}</div>}
                      </div>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: '#fff', fontSize: '26px', fontWeight: 900, lineHeight: 1.05, marginBottom: '6px' }}>
                        {birinci.kullanici_adi}
                      </div>
                      {birinci.unvan ? (
                        <div style={{ color: '#c8c8c2', fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {birinci.unvan}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                    <div style={{ padding: '14px 16px', borderRadius: '18px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ color: '#9f9f99', fontSize: '10px', letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: '6px' }}>
                        Toplam Okuma
                      </div>
                      <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: '42px', lineHeight: 0.9 }}>
                        {birinci.okumaSayisi || 0}
                      </div>
                    </div>
                    <div style={{ padding: '14px 16px', borderRadius: '18px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ color: '#9f9f99', fontSize: '10px', letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: '6px' }}>
                        Konum
                      </div>
                      <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: '42px', lineHeight: 0.9 }}>
                        #1
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ) : null}
          </article>

          <article style={{
            padding: '18px',
            borderRadius: '28px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}>
            <div style={{ marginBottom: '14px' }}>
              <div style={{ color: '#fff', fontSize: '16px', fontWeight: 800, marginBottom: '6px' }}>
                Zirve Sıralaması
              </div>
              <div style={{ color: '#9c9c96', fontSize: '11px', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                2 - 5 arası
              </div>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              {digerleri.map((uye, index) => {
                const gercekSira = index + 2
                const cerceve = cerceveMap[gercekSira - 1]
                const profilHref = uye?.kullanici_adi ? `/profil/${uye.kullanici_adi}` : '#'
                const satir = (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '36px 52px minmax(0, 1fr) auto',
                    gap: '12px',
                    alignItems: 'center',
                    padding: '12px 14px',
                    borderRadius: '18px',
                    background: uye ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    minHeight: '82px',
                  }}>
                    <div style={{ color: '#8f8f8a', fontSize: '13px', fontWeight: 900 }}>#{gercekSira}</div>
                    <div style={{
                      width: '52px',
                      height: '52px',
                      borderRadius: '50%',
                      padding: cerceve ? '2px' : '0',
                      background: cerceve || 'transparent',
                      boxShadow: cerceve ? '0 0 18px rgba(255,255,255,0.08)' : 'none',
                    }}>
                      <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', background: '#111', border: '2px solid rgba(255,255,255,0.1)' }}>
                        {uye?.avatar_url
                          ? <img src={uye.avatar_url} alt={uye.kullanici_adi} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#fff', fontSize: '18px', fontWeight: 800 }}>{uye?.kullanici_adi?.[0]?.toUpperCase() || ''}</div>}
                      </div>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: '#fff', fontSize: '15px', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {uye?.kullanici_adi || ''}
                      </div>
                      {uye?.unvan ? (
                        <div style={{ color: '#9f9f99', fontSize: '11px', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {uye.unvan}
                        </div>
                      ) : null}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: '34px', lineHeight: 0.9 }}>
                        {uye?.okumaSayisi || 0}
                      </div>
                      <div style={{ color: '#bcbcb6', fontSize: '10px', letterSpacing: '0.7px', textTransform: 'uppercase', marginTop: '4px' }}>
                        Okuma
                      </div>
                    </div>
                  </div>
                )

                return uye ? (
                  <Link key={`tum-${uye.id}-${gercekSira}`} href={profilHref} style={{ textDecoration: 'none' }}>
                    {satir}
                  </Link>
                ) : (
                  <div key={`tum-placeholder-${gercekSira}`} style={{ opacity: 0.35 }}>{satir}</div>
                )
              })}
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}

function MiniGorevKutusu() {
  const [oturumKontrolEdildi, setOturumKontrolEdildi] = useState(false)
  const [kullanici, setKullanici] = useState(null)
  const [yukleniyor, setYukleniyor] = useState(false)
  const [gorevDurumu, setGorevDurumu] = useState({
    takip: false,
    okuma: false,
    puan: false,
  })
  const [odulMesaji, setOdulMesaji] = useState('')

  useEffect(() => {
    let aktif = true

    async function yukle(user) {
      if (!user?.id) {
        if (!aktif) return
        setKullanici(null)
        setGorevDurumu({ takip: false, okuma: false, puan: false })
        setOturumKontrolEdildi(true)
        return
      }

      setKullanici(user)
      setYukleniyor(true)

      const [listeCount, okumaCount, puanCount] = await Promise.all([
        supabase.from('okuma_listesi').select('seri_id', { count: 'exact', head: true }).eq('kullanici_id', user.id),
        supabase.from('kullanici_bolum_okumalari').select('id', { count: 'exact', head: true }).eq('kullanici_id', user.id).gte('completion_ratio', 0.7),
        supabase.from('seri_puanlari').select('seri_id', { count: 'exact', head: true }).eq('kullanici_id', user.id),
      ])

      if (!aktif) return

      setGorevDurumu({
        takip: Number(listeCount.count || 0) > 0,
        okuma: Number(okumaCount.count || 0) > 0,
        puan: Number(puanCount.count || 0) > 0,
      })
      setYukleniyor(false)
      setOturumKontrolEdildi(true)
    }

    supabase.auth.getSession().then(({ data }) => {
      yukle(data?.session?.user || null)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      yukle(session?.user || null)
    })

    return () => {
      aktif = false
      listener?.subscription?.unsubscribe()
    }
  }, [])

  const gorevler = [
    {
      key: 'takip',
      tamamlandi: gorevDurumu.takip,
      title: '1 seri takip et',
      desc: 'Yeni bölüm geldiğinde geri çağırabilelim.',
      cta: 'Seri Seç',
      href: '/seriler',
    },
    {
      key: 'okuma',
      tamamlandi: gorevDurumu.okuma,
      title: '1 bölümü bitir',
      desc: 'Kaldığın yeri ve okuma ilerlemeni başlatalım.',
      cta: 'Okumaya Başla',
      href: '/seriler',
    },
    {
      key: 'puan',
      tamamlandi: gorevDurumu.puan,
      title: '1 seriye puan ver',
      desc: 'Zevkini profiline ve önerilere yansıtalım.',
      cta: 'Serileri Gör',
      href: '/seriler',
    },
  ]

  const tamamlanan = gorevler.filter((item) => item.tamamlandi).length

  useEffect(() => {
    async function onboardingOdulunuKontrolEt() {
      if (!kullanici?.id || tamamlanan !== 3) return

      try {
        const { data: { session } } = await supabase.auth.getSession()
        const accessToken = session?.access_token
        if (!accessToken) return

        const response = await fetch('/api/onboarding/reward', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        })

        const body = await response.json().catch(() => ({}))
        if (response.ok && body?.awarded && body?.title?.isim) {
          setOdulMesaji(`${body.title.isim} unvanı açıldı.`)
        }
      } catch (error) {
        console.warn('Onboarding odulu kontrolu atlandi:', error?.message || error)
      }
    }

    onboardingOdulunuKontrolEt()
  }, [kullanici?.id, tamamlanan])

  return (
    <section className="site-section" style={{ marginTop: '24px' }}>
      <div style={{
        padding: '22px',
        borderRadius: '28px',
        border: '1px solid rgba(255,255,255,0.08)',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02))',
        boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
      }}>
        {!oturumKontrolEdildi ? (
          <div style={{ color: '#a3a39d', fontSize: '14px' }}>Hesap avantajlari yukleniyor...</div>
        ) : !kullanici ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '16px', alignItems: 'center' }} className="mini-gorev-hero">
            <div>
              <div style={{ color: 'rgba(255,255,255,0.52)', fontSize: '11px', fontWeight: 800, letterSpacing: '1.2px', textTransform: 'uppercase', marginBottom: '8px' }}>
                Hesap Avantajlari
              </div>
              <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(30px, 4vw, 44px)', lineHeight: 0.92, marginBottom: '10px' }}>
                Kayit Ol, Okuma Deneyimini Ac
              </div>
              <div style={{ color: '#b9b9b4', fontSize: '14px', lineHeight: 1.7, maxWidth: '62ch' }}>
                Kaldigin yeri kaydet, serileri takip et, yeni bolum bildirimi al ve liderlik tablosuna gir. Hesabin oldugunda site seni daha iyi hatirlar.
              </div>
            </div>
            <div style={{ display: 'grid', gap: '10px', minWidth: '220px' }}>
              <Link href="/giris" style={{ minHeight: '48px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '14px', background: '#fff', color: '#111', textDecoration: 'none', fontSize: '13px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                Giris Yap / Kayit Ol
              </Link>
              <div style={{ color: '#8f8f89', fontSize: '12px', textAlign: 'center' }}>
                Takip, rozet ve bildirimler sadece hesapla acilir.
              </div>
            </div>
          </div>
        ) : (
          <>
            {odulMesaji ? (
              <div style={{
                marginBottom: '16px',
                padding: '14px 16px',
                borderRadius: '18px',
                border: '1px solid rgba(16,185,129,0.24)',
                background: 'linear-gradient(180deg, rgba(16,185,129,0.12), rgba(255,255,255,0.03))',
                color: '#d1fae5',
                fontSize: '13px',
                fontWeight: 700,
              }}>
                {odulMesaji}
              </div>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', marginBottom: '18px' }}>
              <div>
                <div style={{ color: 'rgba(255,255,255,0.52)', fontSize: '11px', fontWeight: 800, letterSpacing: '1.2px', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Baslangic Gorevleri
                </div>
                <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(30px, 4vw, 44px)', lineHeight: 0.92, marginBottom: '10px' }}>
                  Ilk 3 Adimi Tamamla
                </div>
                <div style={{ color: '#b9b9b4', fontSize: '14px', lineHeight: 1.7, maxWidth: '60ch' }}>
                  Takip, ilk bolum ve ilk puan; bu uc adimdan sonra site senin icin daha kisilesmis calismaya baslar.
                </div>
                <div style={{ color: '#8f8f89', fontSize: '12px', lineHeight: 1.6, marginTop: '8px' }}>
                  Ünvanlarını profilinden seçebilirsin.
                </div>
              </div>

              <div style={{
                minWidth: '220px',
                padding: '16px 18px',
                borderRadius: '20px',
                border: '1px solid rgba(255,255,255,0.08)',
                background: 'rgba(255,255,255,0.03)',
              }}>
                <div style={{ color: '#999992', fontSize: '10px', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Ilerleme
                </div>
                <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: '42px', lineHeight: 0.9, marginBottom: '10px' }}>
                  {yukleniyor ? '...' : `${tamamlanan}/3`}
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${(tamamlanan / 3) * 100}%`, height: '100%', background: 'linear-gradient(90deg, #7c3aed, #2563eb)' }} />
                </div>
              </div>
            </div>

            <div className="mini-gorev-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '14px' }}>
              {gorevler.map((gorev) => (
                <div key={gorev.key} style={{
                  padding: '18px',
                  borderRadius: '22px',
                  border: `1px solid ${gorev.tamamlandi ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.08)'}`,
                  background: gorev.tamamlandi ? 'linear-gradient(180deg, rgba(16,185,129,0.08), rgba(255,255,255,0.03))' : 'rgba(255,255,255,0.03)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ color: '#fff', fontSize: '16px', fontWeight: 800 }}>{gorev.title}</div>
                    <div style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      display: 'grid',
                      placeItems: 'center',
                      background: gorev.tamamlandi ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.06)',
                      color: gorev.tamamlandi ? '#34d399' : '#8d8d87',
                      fontSize: '14px',
                      fontWeight: 900,
                    }}>
                      {gorev.tamamlandi ? '✓' : '•'}
                    </div>
                  </div>
                  <div style={{ color: '#a6a6a0', fontSize: '13px', lineHeight: 1.7, minHeight: '44px', marginBottom: '14px' }}>
                    {gorev.desc}
                  </div>
                  {gorev.tamamlandi ? (
                    <div style={{ color: '#34d399', fontSize: '11px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                      Tamamlandi
                    </div>
                  ) : (
                    <Link href={gorev.href} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: '42px', padding: '0 14px', borderRadius: '12px', background: '#fff', color: '#111', textDecoration: 'none', fontSize: '12px', fontWeight: 800, letterSpacing: '0.7px', textTransform: 'uppercase' }}>
                      {gorev.cta}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function HomeForumSection({ topics = [] }) {
  const sohbetler = topics.filter((topic) => !topic.sabitlendi).slice(0, 5)
  const gosterilenler = sohbetler.length > 0 ? sohbetler : topics.slice(0, 5)
  const toplamYanit = topics.reduce((sum, topic) => sum + Number(topic.yanit_sayisi || 0), 0)

  return (
    <section className="home-forum-band">
      <div className="site-section home-forum-grid">
        <div className="home-forum-intro">
          <span className="home-forum-kicker"><Users size={14} /> Konsey Forum</span>
          <h2>Okudukların<br />masada kalsın.</h2>
          <p>Teorileri konuş, yeni başlıklar aç ve Konsey okurlarıyla aynı masaya otur.</p>
          <div className="home-forum-totals"><span><strong>{topics.length}</strong> güncel konu</span><span><strong>{toplamYanit}</strong> yanıt</span></div>
          <Link href="/forum">Foruma Git <ArrowRight size={17} /></Link>
        </div>

        <div className="home-forum-topics">
          <div className="home-forum-topics-head"><strong>Son konuşmalar</strong><Link href="/forum">Tümünü gör <ArrowRight size={14} /></Link></div>
          {gosterilenler.map((topic) => (
            <Link href={topic.href || `/forum/konu/${topic.slug}`} key={topic.id} className="home-forum-topic-row">
              <span className="home-forum-topic-icon">{topic.sabitlendi ? <Pin size={15} /> : <MessageSquare size={15} />}</span>
              <span className="home-forum-topic-copy"><strong>{topic.spoiler ? 'Spoiler içeren konu' : topic.baslik}</strong><small>{topic.profil?.kullanici_adi || 'Konsey Üyesi'} · {topic.kategori}</small></span>
              <span className="home-forum-topic-stats"><MessageSquare size={13} /> {topic.yanit_sayisi || 0}<Eye size={13} /> {topic.goruntulenme_sayisi || 0}</span>
            </Link>
          ))}
          {gosterilenler.length === 0 ? <div className="home-forum-empty">İlk konuşmayı başlatmak için forum seni bekliyor.</div> : null}
        </div>
      </div>
    </section>
  )
}

function IndependentWorksSection() {
  return (
    <section className="home-independent-band">
      <div className="site-section home-independent-grid">
        <div className="home-independent-mark" aria-hidden="true"><BookOpen size={28} /></div>
        <div className="home-independent-copy">
          <span>Bağımsız yerli çizgi romanlar</span>
          <h2>Hikâyen senin.<br />Yayın desteği Konsey&apos;den.</h2>
          <p>Kendi çizgi romanını üretiyorsan, eserini Konsey Comics okurlarıyla buluşturma fırsatı için bize ulaş.</p>
        </div>
        <Link href="/yerli-eserler">Detayları Gör <ArrowRight size={17} /></Link>
      </div>
    </section>
  )
}

export default function Home({ seriler: initialSeries = [], bolumler: initialChapters = [], siteAyarlari: initialSettings = {}, liderlik = {}, forumTopics = [], renderedAt = null }) {
  const [catalog, setCatalog] = useState(() => ({ seriler: initialSeries, bolumler: initialChapters, siteAyarlari: initialSettings }))
  const [heroReady, setHeroReady] = useState(false)
  const { seriler, bolumler, siteAyarlari } = catalog
  useEffect(() => {
    let active = true
    loadLiveHome(publicBrowser).then(latest => {
      if (active) { setCatalog(latest); setHeroReady(true) }
    }).catch(() => { if (active) setHeroReady(true) })
    return () => { active = false }
  }, [])
  const [currentTime, setCurrentTime] = useState(null)
  useEffect(() => {
    const updateTime = () => setCurrentTime(Date.now())
    updateTime()
    const timer = window.setInterval(updateTime, 30000)
    return () => window.clearInterval(timer)
  }, [])
  const loading = false
  const [arama, setArama] = useState('')
  const [aramaAcik, setAramaAcik] = useState(false)
  const [oneriIndex, setOneriIndex] = useState(0)
  const [authBildirimKapali, setAuthBildirimKapali] = useState(false)
  const [authDurumu, setAuthDurumu] = useState('')
  const aramaRef = useRef(null)

  function findSeriById(id) {
    return seriler.find(item => String(item.id) === String(id))
  }

  const oneCikanlar = seriler.filter(s => s.one_cikan)
  const heroSeriler = oneCikanlar.length > 0 ? oneCikanlar : seriler
  const heroSlides = Array.isArray(siteAyarlari.anasayfa_hero_slider)
    ? siteAyarlari.anasayfa_hero_slider
        .filter(slide => {
          if (slide?.aktif === false || slide?.cop_kutusu_id) return false
          const baslangic = slide?.baslangic_tarihi ? new Date(slide.baslangic_tarihi).getTime() : null
          const bitis = slide?.bitis_tarihi ? new Date(slide.bitis_tarihi).getTime() : null
          if ((baslangic || bitis) && currentTime === null) return false
          return (!baslangic || baslangic <= currentTime) && (!bitis || bitis > currentTime)
        })
        .map((slide, index) => {
          const seri = findSeriById(slide.seri_id)
          if (slide?.seri_id && !seri) return null
          return {
            id: slide.id || `hero-slide-${index}`,
            baslik: slide.baslik || seri?.baslik || '',
            ozet: slide.aciklama || seri?.ozet || '',
            kapak_url: slide.kapak_url || seri?.kapak_url || '',
            hero_gorsel_url: slide.arka_plan_url || seri?.hero_gorsel_url || seri?.arkaplan_url || '',
            arka_plan_fit: slide.arka_plan_fit || 'cover', arka_plan_zoom: slide.arka_plan_zoom || 1,
            arka_plan_pozisyon: typeof slide.arka_plan_x === 'number' && typeof slide.arka_plan_y === 'number'
              ? `${slide.arka_plan_x}% ${slide.arka_plan_y}%`
              : slide.arka_plan_pozisyon || 'center center',
            arka_plan_x: slide.arka_plan_x ?? 50,
            arka_plan_y: slide.arka_plan_y ?? 50,
            slug: seri?.slug || '',
            href: slide.buton1_link || (seri?.slug ? `/seri/${seri.slug}` : '/seriler'),
            secondary_href: slide.buton2_link || '/seriler',
            primary_label: slide.buton1_metin || (seri?.slug ? 'İncele →' : 'Keşfet →'),
            secondary_label: slide.buton2_metin || 'Tüm Seriler',
            badge: slide.badge || (seri?.one_cikan ? 'Öne Çıkan' : 'Konsey Seçkisi'),
            kategori_etiket: slide.kategori_etiket || seri?.kategoriler?.isim || '',
            durum: slide.durum || seri?.durum || '',
            one_cikan: seri?.one_cikan || false,
          }
        })
        .filter(slide => slide?.baslik)
    : []
  const populerSeriler = [...seriler]
    .sort((a, b) => {
      const readDiff = Number(b.goruntuleme_sayisi || 0) - Number(a.goruntuleme_sayisi || 0)
      if (readDiff !== 0) return readDiff
      return Number(b.ortalama_puan || 0) - Number(a.ortalama_puan || 0)
    })
    .slice(0, 5)
  const sonBolumlerVitrin = bolumler.slice(0, 6)
  const turKartlari = SERI_TURLERI.map(tur => ({
    ...tur,
    count: seriler.filter(seri => hasCategoryMatch(seri, [tur.key])).length,
  }))
  const onerilenSeriHavuzu = [...oneCikanlar, ...populerSeriler, ...seriler]
    .filter((seri, index, arr) => arr.findIndex(item => String(item.id) === String(seri.id)) === index)
    .slice(0, 8)
  const bugunOnerisi = onerilenSeriHavuzu[oneriIndex % Math.max(onerilenSeriHavuzu.length, 1)] || null
  const hizliAramaChipleri = onerilenSeriHavuzu.slice(0, 4)
  const temizArama = normalizeCategory(arama.trim())
  const hizliAramaSonuclari = temizArama
    ? seriler.filter(seri => {
        const havuz = [
          seri.baslik,
          seri.aciklama,
          seri.kategoriler?.isim,
          seri.kategori,
          seri.yazar,
          seri.cizer,
          seri.yayinci,
        ].map(normalizeCategory).join(' ')

        return havuz.includes(temizArama)
      }).slice(0, 6)
    : []

  useEffect(() => {
    function handleDisTiklama(e) {
      if (aramaRef.current && !aramaRef.current.contains(e.target)) {
        setAramaAcik(false)
      }
    }

    document.addEventListener('mousedown', handleDisTiklama)
    return () => document.removeEventListener('mousedown', handleDisTiklama)
  }, [])

  useEffect(() => {
    setAuthBildirimKapali(false)
  }, [authDurumu])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    setAuthDurumu(url.searchParams.get('auth') || '')
  }, [])

  function aramayaGit() {
    const deger = arama.trim()
    setAramaAcik(false)
    window.location.assign(deger ? `/seriler?q=${encodeURIComponent(deger)}` : '/seriler')
  }

  function handleHizliArama(e) {
    e.preventDefault()
    aramayaGit()
  }

  function siradakiOneri() {
    if (onerilenSeriHavuzu.length <= 1) return
    setOneriIndex(prev => (prev + 1) % onerilenSeriHavuzu.length)
  }

  return (
    <main style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
        .grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; }
        .grid-bolumler-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
        .grid-bolumler-6 { display: grid; grid-template-columns: repeat(6, 1fr); gap: 14px; }
        .grid-bolumler { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
        .home-categories { display: grid; grid-template-columns: 1.5fr 1fr; gap: 18px; }
        .home-categories-right { display: grid; grid-template-rows: 1fr 1fr; gap: 18px; }
        .home-search-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.65fr); gap: 18px; align-items: stretch; }
        .series-showcase-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; }
        .series-showcase-grid > *:nth-child(1),
        .series-showcase-grid > *:nth-child(2) { grid-column: span 6; }
        .series-showcase-grid > *:nth-child(n+3) { grid-column: span 4; }
        .home-forum-band { margin-top: var(--section-gap); border-top: 1px solid #282311; border-bottom: 1px solid #282311; background: #0a0a09; }
        .home-forum-grid { display: grid; grid-template-columns: minmax(280px, .72fr) minmax(0, 1.28fr); gap: 48px; align-items: center; padding-top: 48px; padding-bottom: 48px; }
        .home-forum-intro { min-width: 0; }
        .home-forum-kicker { display: inline-flex; align-items: center; gap: 7px; color: #e0b74c; font-size: 10px; font-weight: 900; letter-spacing: 1.2px; text-transform: uppercase; }
        .home-forum-intro h2 { margin: 12px 0 14px; color: #f2f2ed; font-family: var(--font-display); font-size: clamp(48px, 6vw, 78px); line-height: .88; letter-spacing: 0; text-transform: uppercase; }
        .home-forum-intro p { max-width: 42ch; margin: 0; color: #a3a39d; font-size: 14px; line-height: 1.75; }
        .home-forum-totals { display: flex; gap: 22px; margin: 22px 0; color: #777772; font-size: 11px; }.home-forum-totals strong { color: #e5e5df; font-size: 16px; }
        .home-forum-intro > a { min-height: 44px; display: inline-flex; align-items: center; gap: 8px; padding: 0 16px; border-radius: 6px; background: #e0b74c; color: #090909; font-size: 12px; font-weight: 900; text-decoration: none; }
        .home-forum-topics { border: 1px solid #292929; border-radius: 6px; background: #0d0d0d; overflow: hidden; }
        .home-forum-topics-head { min-height: 48px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; border-bottom: 1px solid #252525; }.home-forum-topics-head strong { color: #ededE8; font-size: 12px; }.home-forum-topics-head a { display: inline-flex; align-items: center; gap: 5px; color: #a88b43; font-size: 10px; font-weight: 800; text-decoration: none; }
        .home-forum-topic-row { min-height: 68px; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 0 16px; border-bottom: 1px solid #222; color: inherit; text-decoration: none; }.home-forum-topic-row:last-child { border-bottom: 0; }.home-forum-topic-row:hover { background: #121212; }
        .home-forum-topic-icon { width: 32px; height: 32px; display: grid; place-items: center; border: 1px solid #403720; border-radius: 4px; color: #d6ad4d; }
        .home-forum-topic-copy { min-width: 0; display: grid; gap: 5px; }.home-forum-topic-copy strong { overflow: hidden; color: #e6e6e1; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }.home-forum-topic-copy small { color: #6f6f69; font-size: 10px; }
        .home-forum-topic-stats { display: flex; align-items: center; gap: 6px; color: #73736e; font-size: 10px; }.home-forum-empty { padding: 28px 16px; color: #777; font-size: 12px; text-align: center; }
        .home-independent-band { margin-top: var(--section-gap); border-top: 1px solid #3d331c; border-bottom: 1px solid #3d331c; background: #0c0b08; }
        .home-independent-grid { min-height: 240px; display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; align-items: center; gap: 34px; padding-top: 42px; padding-bottom: 42px; }
        .home-independent-mark { width: 68px; height: 68px; display: grid; place-items: center; border: 1px solid #55471f; color: #e0b74c; }
        .home-independent-copy > span { color: #e0b74c; font-size: 10px; font-weight: 900; letter-spacing: 1.3px; text-transform: uppercase; }
        .home-independent-copy h2 { margin: 10px 0 12px; color: #f0f0eb; font-family: var(--font-display); font-size: 60px; font-weight: 400; line-height: .9; text-transform: uppercase; }
        .home-independent-copy p { max-width: 66ch; margin: 0; color: #989891; font-size: 14px; line-height: 1.7; }
        .home-independent-grid > a { min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 17px; border: 1px solid #6a5726; border-radius: 6px; color: #e8c466; font-size: 12px; font-weight: 900; text-decoration: none; white-space: nowrap; }
        @media (max-width: 960px) {
          .grid-4 { grid-template-columns: repeat(3, 1fr) !important; }
          .grid-5 { grid-template-columns: repeat(3, 1fr) !important; }
          .grid-bolumler-5 { grid-template-columns: repeat(3, 1fr) !important; }
          .grid-bolumler-6 { grid-template-columns: repeat(3, 1fr) !important; }
          .grid-bolumler { grid-template-columns: repeat(3, 1fr) !important; }
          .home-categories { grid-template-columns: 1fr !important; }
          .home-categories-right { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none !important; }
          .home-search-grid { grid-template-columns: 1fr !important; }
          .series-showcase-grid > *:nth-child(1),
          .series-showcase-grid > *:nth-child(2) { grid-column: span 12; }
          .series-showcase-grid > *:nth-child(n+3) { grid-column: span 4; }
          .leaderboard-single-grid { grid-template-columns: 1fr !important; }
          .mini-gorev-grid { grid-template-columns: 1fr !important; }
          .mini-gorev-hero { grid-template-columns: 1fr !important; }
          .home-forum-grid { grid-template-columns: 1fr; }
          .home-independent-grid { grid-template-columns: 68px minmax(0, 1fr); }
          .home-independent-copy h2 { font-size: 52px; }
          .home-independent-grid > a { grid-column: 2; justify-self: start; }
        }
        @media (max-width: 640px) {
          .home-section-heading { margin-bottom: 22px !important; }
          .home-section-kicker { font-size: 10px !important; letter-spacing: 1.1px !important; }
          .grid-4,
          .grid-5,
          .grid-bolumler-5,
          .grid-bolumler,
          .home-categories,
          .home-categories-right,
          .home-search-grid,
          .series-showcase-grid { gap: 12px !important; }
          .grid-4 { grid-template-columns: repeat(2, 1fr) !important; }
          .grid-5 { grid-template-columns: repeat(2, 1fr) !important; }
          .grid-bolumler-5 { grid-template-columns: repeat(2, 1fr) !important; }
          .grid-bolumler-6 { grid-template-columns: repeat(2, 1fr) !important; }
          .grid-bolumler { grid-template-columns: repeat(2, 1fr) !important; }
          .home-categories-right { grid-template-columns: 1fr !important; }
          .home-categories-right { grid-template-rows: auto auto !important; }
          .showcase-card { min-height: 216px !important; border-radius: 20px !important; }
          .showcase-card.is-large { min-height: 240px !important; }
          .category-block { min-height: 180px !important; border-radius: 20px !important; }
          .category-block.is-large { min-height: 300px !important; }
          .series-showcase-grid > * { grid-column: span 12 !important; }
          .leaderboard-single-grid { grid-template-columns: 1fr !important; }
          .mini-gorev-grid { grid-template-columns: 1fr !important; }
          .mini-gorev-hero { grid-template-columns: 1fr !important; }
          .home-forum-grid { gap: 28px; padding-top: 36px; padding-bottom: 36px; }
          .home-forum-topic-row { grid-template-columns: 34px minmax(0, 1fr); }.home-forum-topic-stats { display: none; }
          .home-independent-grid { grid-template-columns: 1fr; gap: 22px; }
          .home-independent-copy h2 { font-size: 44px; }
          .home-independent-grid > a { grid-column: 1; width: 100%; }
        }
      `}</style>

      <Navbar />
      {authDurumu === 'email-changed' && !authBildirimKapali && (
        <section className="site-section" style={{ marginTop: '20px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '14px',
            padding: '16px 18px',
            borderRadius: '22px',
            border: '1px solid rgba(74,222,128,0.2)',
            background: 'linear-gradient(180deg, rgba(20,83,45,0.36), rgba(20,83,45,0.18))',
            boxShadow: '0 18px 40px rgba(0,0,0,0.12)',
          }}>
            <div>
              <div style={{ color: '#bbf7d0', fontSize: '11px', fontWeight: 800, letterSpacing: '1.1px', textTransform: 'uppercase', marginBottom: '8px' }}>
                Hesap Güncellendi
              </div>
              <div style={{ color: '#fff', fontSize: '16px', fontWeight: 700, marginBottom: '6px' }}>
                E-posta değişimi onaylandı.
              </div>
              <div style={{ color: 'rgba(255,255,255,0.72)', fontSize: '13px', lineHeight: 1.7 }}>
                Hesabın artık yeni e-posta adresinle güncel. Sonraki girişlerinde bu adresi kullanabilirsin.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthBildirimKapali(true)
                window.location.replace('/')
              }}
              style={{
                flexShrink: 0,
                minHeight: '40px',
                padding: '0 14px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 800,
                letterSpacing: '0.6px',
                textTransform: 'uppercase',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Kapat
            </button>
          </div>
        </section>
      )}
      {heroReady ? <Hero seriler={heroSeriler} slides={heroSlides} /> : <div aria-label="Slider yükleniyor" style={{minHeight:'60vh',background:'#090a0d'}} />}

      <section className="site-section" style={{ marginTop: '28px' }}>
        <div className="home-search-grid">
          <div style={{
            padding: '22px',
            borderRadius: '28px',
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02))',
            boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
          }}>
            <div style={{ textAlign: 'center', marginBottom: '16px' }}>
              <div style={{ color: 'rgba(255,255,255,0.52)', fontSize: '11px', fontWeight: 800, letterSpacing: '1.4px', textTransform: 'uppercase', marginBottom: '8px' }}>
                Hızlı Arama
              </div>
              <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(32px, 5vw, 48px)', lineHeight: 0.92, marginBottom: '8px' }}>
                Aradığın Seriyi Direkt Bul
              </div>
              <p style={{ margin: 0, color: '#9c9c96', fontSize: '14px', lineHeight: 1.7 }}>
                Seri, yazar, çizer veya evren ara. Sonuçları tam arşiv sayfasında açalım.
              </p>
            </div>

            <div ref={aramaRef} style={{ position: 'relative' }}>
              <form onSubmit={handleHizliArama} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '12px' }}>
                <input
                  value={arama}
                  onChange={e => {
                    setArama(e.target.value)
                    setAramaAcik(true)
                  }}
                  onFocus={() => {
                    if (arama.trim()) setAramaAcik(true)
                  }}
                  placeholder="Örnek: Daredevil, Spider-Man, Punisher..."
                  aria-label="Ana sayfa hızlı arama"
                  style={{
                    width: '100%',
                    minHeight: '54px',
                    padding: '0 18px',
                    borderRadius: '16px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(0,0,0,0.32)',
                    color: '#fff',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    minHeight: '54px',
                    padding: '0 20px',
                    borderRadius: '16px',
                    border: 'none',
                    background: '#fff',
                    color: '#111',
                    fontSize: '13px',
                    fontWeight: 800,
                    fontFamily: 'inherit',
                    letterSpacing: '0.7px',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                  }}
                >
                  Ara
                </button>
              </form>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '12px' }}>
                {hizliAramaChipleri.map(chip => (
                  <Link
                    key={chip.id}
                    href={`/seri/${chip.slug}`}
                    style={{
                      minHeight: '34px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '0 12px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255,255,255,0.08)',
                      background: 'rgba(255,255,255,0.04)',
                      color: '#d8d8d2',
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.7px',
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                      textDecoration: 'none',
                    }}
                  >
                    {chip.baslik}
                  </Link>
                ))}
              </div>

              {aramaAcik && temizArama && (
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 10px)',
                  left: 0,
                  right: 0,
                  padding: '10px',
                  borderRadius: '20px',
                  border: '1px solid rgba(255,255,255,0.08)',
                  background: 'rgba(10,10,10,0.96)',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(16px)',
                  zIndex: 20,
                }}>
                  {hizliAramaSonuclari.length > 0 ? (
                    <>
                      <div style={{ padding: '6px 8px 10px', color: 'rgba(255,255,255,0.44)', fontSize: '11px', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase' }}>
                        Eşleşen Seriler
                      </div>
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {hizliAramaSonuclari.map(seri => (
                          <Link
                            key={seri.id}
                            href={`/seri/${seri.slug}`}
                            onClick={() => setAramaAcik(false)}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '56px minmax(0, 1fr)',
                              gap: '12px',
                              alignItems: 'center',
                              padding: '10px',
                              borderRadius: '16px',
                              textDecoration: 'none',
                              background: 'rgba(255,255,255,0.03)',
                              border: '1px solid rgba(255,255,255,0.04)',
                            }}
                          >
                            <div style={{
                              position: 'relative',
                              width: '56px',
                              aspectRatio: '0.72',
                              borderRadius: '12px',
                              overflow: 'hidden',
                              background: '#161616',
                            }}>
                              {seri.kapak_url ? (
                                <Image src={seri.kapak_url} alt={seri.baslik} fill sizes="56px" style={{ objectFit: 'cover' }} />
                              ) : (
                                <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.6)', fontSize: '10px', textAlign: 'center', padding: '6px' }}>
                                  {seri.baslik}
                                </div>
                              )}
                            </div>
                            <div style={{ minWidth: 0, textAlign: 'left' }}>
                              <div style={{ color: '#fff', fontSize: '14px', fontWeight: 700, lineHeight: 1.3, marginBottom: '4px' }}>
                                {seri.baslik}
                              </div>
                              <div style={{ color: 'rgba(255,255,255,0.48)', fontSize: '11px', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                                {seri.kategoriler?.isim || 'Arşiv'}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={aramayaGit}
                        style={{
                          width: '100%',
                          marginTop: '10px',
                          minHeight: '44px',
                          borderRadius: '14px',
                          border: '1px solid rgba(255,255,255,0.08)',
                          background: 'rgba(255,255,255,0.04)',
                          color: '#fff',
                          fontSize: '12px',
                          fontWeight: 800,
                          fontFamily: 'inherit',
                          letterSpacing: '0.8px',
                          textTransform: 'uppercase',
                          cursor: 'pointer',
                        }}
                      >
                        Tüm Sonuçları Gör
                      </button>
                    </>
                  ) : (
                    <div style={{ padding: '14px 10px', color: 'rgba(255,255,255,0.52)', fontSize: '13px' }}>
                      Bu arama için hızlı sonuç bulamadık. Yine de tüm arşivde arayabilirsin.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '28px',
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))',
            boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
            minHeight: '100%',
          }}>
            {bugunOnerisi?.kapak_url && (
              <Image
                src={bugunOnerisi.kapak_url}
                alt={bugunOnerisi.baslik}
                fill
                sizes="(max-width: 960px) 100vw, 440px"
                style={{ objectFit: 'cover', opacity: 0.24 }}
              />
            )}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.88) 100%)' }} />
            <div style={{ position: 'relative', zIndex: 1, height: '100%', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '18px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
                  <div style={{ color: '#f5b942', fontSize: '11px', fontWeight: 800, letterSpacing: '1.3px', textTransform: 'uppercase' }}>
                    Bugün Ne Okusak?
                  </div>
                  {onerilenSeriHavuzu.length > 1 && (
                    <button
                      type="button"
                      onClick={siradakiOneri}
                      style={{
                        minHeight: '28px',
                        padding: '0 10px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: 'rgba(255,255,255,0.05)',
                        color: '#fff',
                        fontSize: '10px',
                        fontWeight: 800,
                        fontFamily: 'inherit',
                        letterSpacing: '0.8px',
                        textTransform: 'uppercase',
                        cursor: 'pointer',
                      }}
                    >
                      Değiştir
                    </button>
                  )}
                </div>
                <div style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(30px, 4vw, 42px)', lineHeight: 0.92, marginBottom: '10px' }}>
                  {bugunOnerisi?.baslik || 'Konsey Önerisi'}
                </div>
                <p style={{ margin: 0, color: '#c2c2bd', fontSize: '14px', lineHeight: 1.7 }}>
                  {bugunOnerisi?.ozet
                    ? `${String(bugunOnerisi.ozet).slice(0, 120)}${String(bugunOnerisi.ozet).length > 120 ? '...' : ''}`
                    : 'Aramak istemiyorsan, bugünün öne çıkan serisini tek dokunuşla aç.'}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ minHeight: '28px', display: 'inline-flex', alignItems: 'center', padding: '0 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                  {bugunOnerisi?.kategoriler?.isim || 'Arşiv'}
                </span>
                {isRecentlyAddedSeries(bugunOnerisi?.created_at) && (
                  <span style={{ minHeight: '28px', display: 'inline-flex', alignItems: 'center', padding: '0 10px', borderRadius: '999px', background: 'rgba(255,92,32,0.92)', color: '#fff', fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    Yeni Seri
                  </span>
                )}
                {bugunOnerisi?.durum && (
                  <span style={{ minHeight: '28px', display: 'inline-flex', alignItems: 'center', padding: '0 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    {bugunOnerisi.durum}
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gap: '10px' }}>
                <Link
                  href={bugunOnerisi?.slug ? `/seri/${bugunOnerisi.slug}` : '/seriler'}
                  style={{
                    minHeight: '48px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '16px',
                    background: '#fff',
                    color: '#111',
                    textDecoration: 'none',
                    fontSize: '13px',
                    fontWeight: 800,
                    letterSpacing: '0.7px',
                    textTransform: 'uppercase',
                  }}
                >
                  Hemen Oku
                </Link>
                <button
                  type="button"
                  onClick={() => window.location.assign('/seriler?sirala=okunan')}
                  style={{
                    minHeight: '42px',
                    borderRadius: '14px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.04)',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 800,
                    fontFamily: 'inherit',
                    letterSpacing: '0.8px',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                  }}
                >
                  Konsey Önerileri
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <MiniGorevKutusu />

      {(bolumler.length > 0 || loading) && (
        <section className="site-section" style={{ marginTop: 'var(--section-gap)' }}>
          <div className="home-section-heading" style={{ marginBottom: '30px', textAlign: 'center' }}>
            <h2 style={{ margin: 0, color: '#fff', fontFamily: 'var(--font-display)', fontSize: 'clamp(40px, 5vw, 64px)', lineHeight: 0.95, textTransform: 'uppercase' }}>
              Son Eklenen Bölümler
            </h2>
            <p className="home-section-kicker" style={{ margin: '8px 0 0', color: '#b8b8b2', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
              Yeni eklenen bölümler
            </p>
          </div>
          {loading
            ? <LoadingGrid count={6} className="grid-bolumler-6" />
            : <div className="grid-bolumler-6">{sonBolumlerVitrin.map(b => <BolumKart key={b.id} bolum={b} now={currentTime ?? renderedAt} />)}</div>
          }
        </section>
      )}

      {!loading && populerSeriler.length > 0 && (
        <section className="site-section" style={{ marginTop: 'var(--section-gap)' }}>
          <div className="home-section-heading" style={{ textAlign: 'center', marginBottom: '28px' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'clamp(38px, 5vw, 62px)', lineHeight: 0.95, letterSpacing: '0.8px', color: 'var(--text)' }}>
              En Çok Okunan Seriler
            </h2>
            <p className="home-section-kicker" style={{ margin: '8px 0 0', color: '#b8b8b2', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
              Okurların en çok döndüğü seri vitrinleri
            </p>
          </div>
          <div className="grid-5">
            {populerSeriler.map((seri, index) => (
              <PopulerSeriKart key={seri.id} seri={seri} sira={index + 1} />
            ))}
          </div>
        </section>
      )}

      <IndependentWorksSection />

      <HomeForumSection topics={forumTopics} />

      {!loading && (
        <LiderlikTablosu liderlik={liderlik} />
      )}

      <Footer />
    </main>
  )
}
