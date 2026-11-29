import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { isTrustedBrowserRequest, isUuid } from '../../lib/requestSecurity'

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase server environment variables are missing.')
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function getClientIp(req) {
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim()
  }

  return (
    req.headers.get('x-real-ip') ||
    req.headers.get('x-vercel-forwarded-for') ||
    req.headers.get('cf-connecting-ip') ||
    ''
  ).trim()
}

function getTurkeyDateKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function hashIp(ip) {
  return createHash('sha256').update(String(ip || '')).digest('hex')
}

export async function POST(req) {
  try {
    const { bolumId } = await req.json()

    if (!isTrustedBrowserRequest(req)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    }

    if (!bolumId || !isUuid(bolumId)) {
      return NextResponse.json({ error: 'Missing chapter id.' }, { status: 400 })
    }

    const clientIp = getClientIp(req)
    if (!clientIp) {
      return NextResponse.json({ ok: false, reason: 'missing_ip' }, { status: 200 })
    }

    const adminClient = getAdminClient()
    const goruntulenmeGunu = getTurkeyDateKey()
    const ipHash = hashIp(clientIp)

    // The log insert and counter increment commit together, including duplicate retries.
    const { data: counted, error } = await adminClient.rpc('record_content_view_v1', {
      p_kind: 'chapter', p_content_id: bolumId, p_ip_hash: ipHash, p_day: goruntulenmeGunu,
    })
    if (error || typeof counted !== 'boolean') {
      return NextResponse.json({ error: 'View tracking could not be saved.' }, { status: 503 })
    }

    return NextResponse.json({ ok: true, counted })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Chapter view tracking failed.' }, { status: 500 })
  }
}
