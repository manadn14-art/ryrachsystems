// ============================================================
// RYRACH SYSTEMS — AGENTS PORTAL DASHBOARD
// Agent No + PIN session. Tabs: Home / Bundles / Sell /
// Licenses / Payments / Withdraw / Materials.
// Talks to Supabase RPC functions.
//
// NEW IN THIS VERSION
//   - Withdraw tab: request commission payouts, save payout
//     details, follow paid/rejected status and live balance.
//   - Materials tab: flyers, PDFs, audio and price sheets per
//     system — read in preview, download or listen.
//   - Bundles: every claim carries the phone number the bundle
//     must reach (pre-filled from the profile, editable each time).
//   - One-time onboarding: before the first bundle claim the
//     agent signs the agent agreement (MOU) with a finger
//     signature and uploads ID front, ID back and a selfie
//     holding the ID. The office approves it in /admin.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  mk,
  agentDashboard,
  agentCreateRequest,
  agentRecordPayment,
  agentLogout,
} from './lib/agents'
import { AGENT_CATALOG } from './data/agentPlans'
import { WHATSAPP_LINK, SUPABASE_URL, SUPABASE_ANON_KEY } from './config'
import './agent.css'

const TABS = [
  { id: 'home', label: 'Home' },
  { id: 'claim', label: 'Bundles' },
  { id: 'sell', label: 'Sell' },
  { id: 'licenses', label: 'Licenses' },
  { id: 'payments', label: 'Payments' },
  { id: 'withdraw', label: 'Withdraw' },
  { id: 'materials', label: 'Materials' },
]

const CHIP = {
  pending: 'ap-chip ap-chip-wait',
  approved: 'ap-chip ap-chip-ok',
  sent: 'ap-chip ap-chip-ok',
  installed: 'ap-chip ap-chip-ok',
  confirmed: 'ap-chip ap-chip-ok',
  active: 'ap-chip ap-chip-ok',
  paid: 'ap-chip ap-chip-ok',
  rejected: 'ap-chip ap-chip-bad',
  revoked: 'ap-chip ap-chip-bad',
}

const METHODS = [
  { v: 'airtel_money', l: 'Airtel Money' },
  { v: 'tnm_mpamba', l: 'TNM Mpamba' },
  { v: 'bank', l: 'Bank transfer' },
  { v: 'cash', l: 'Cash' },
]

const METHOD_LABEL = {
  airtel_money: 'Airtel Money',
  tnm_mpamba: 'TNM Mpamba',
  bank: 'Bank transfer',
  cash: 'Cash',
}

const EMPTY_CLIENT = {
  client_name: '',
  client_org: '',
  client_phone: '',
  client_email: '',
  client_location: '',
  notes: '',
}

const EMPTY_PAY = {
  client_name: '',
  amount_mk: '',
  kind: 'sale',
  method: 'airtel_money',
  reference: '',
  note: '',
  request_id: '',
}

const EMPTY_NEW_PAYOUT = {
  method: 'airtel_money',
  recipient_name: '',
  recipient_phone: '',
  recipient_detail: '',
  save_new: true,
}

// Extra styling for the new tabs (agreement box, signature pad,
// payout radio list, material chips and badges).
const EXTRA_CSS = `
.ob-mou{max-height:280px;overflow:auto;border:1px solid #e5e7eb;border-radius:10px;padding:12px;font-size:13px;line-height:1.55;background:#fff}
.ob-mou h4{margin:0 0 8px;color:#4c1d95;font-size:14px}
.ob-mou p{margin:7px 0}
.ob-file-row{display:flex;align-items:center;gap:10px;margin:6px 0 10px}
.ob-thumb{width:84px;height:62px;object-fit:cover;border-radius:8px;border:1px solid #e5e7eb;background:#f9fafb}
.ob-method{display:flex;align-items:flex-start;gap:9px;margin:7px 0;font-size:14px;line-height:1.4}
.ob-method input{margin-top:3px;flex:none}
.ob-check{display:flex;align-items:flex-start;gap:9px;font-size:14px;margin:12px 0}
.ob-check input{margin-top:3px;flex:none}
.sig-pad{width:100%;max-width:360px;height:170px;border:1px dashed #9ca3af;border-radius:10px;background:#fff;touch-action:none;display:block;margin-bottom:8px}
.mat-chip{border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600;cursor:pointer}
.mat-chip-on{background:#4c1d95;border-color:#4c1d95;color:#fff}
.mat-kind{background:#f3f0ff;color:#4c1d95;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:800;white-space:nowrap}
.mat-img{max-width:220px;border-radius:8px;border:1px solid #e5e7eb;margin-top:8px}
a.ap-btn-sm{text-decoration:none;display:inline-block}
`

const SESSION_KEY = 'ryr_agent_session'

function agentToken() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    return s && s.token ? s.token : null
  } catch (e) {
    return null
  }
}

// Low-level RPC helper for the NEW functions (the original helpers in
// lib/agents.js are untouched — this only adds the new calls).
async function rpcAgent(fnName, body = {}) {
  const token = agentToken()
  if (!token) return { ok: false, error: 'NOT_LOGGED_IN' }
  let res
  try {
    res = await fetch(
      SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/rpc/' + fnName,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ p_token: token, ...body }),
      }
    )
  } catch (e) {
    return { ok: false, error: 'Network error — check your connection.' }
  }
  let j = null
  try { j = await res.json() } catch (e) { /* empty body is fine */ }
  if (!res.ok) {
    const msg = ((j && (j.message || j.error)) || 'Server error ' + res.status).replace(/^Error: /, '')
    if (/expired|session/i.test(msg)) return { ok: false, error: 'NOT_LOGGED_IN' }
    return { ok: false, error: msg }
  }
  const r = Array.isArray(j) ? j[0] : j
  if (!r) return { ok: false, error: 'The server returned nothing. Try again.' }
  if (r.ok === false && /expired|session/i.test(r.error || '')) {
    return { ok: false, error: 'NOT_LOGGED_IN' }
  }
  return r
}

// Upload one file into the PRIVATE agent_kyc bucket (ID photos + signature)
async function storageUpload(path, file) {
  try {
    const res = await fetch(
      SUPABASE_URL.replace(/\/+$/, '') + '/storage/v1/object/agent_kyc/' + path,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
          'Content-Type': (file && file.type) || 'application/octet-stream',
        },
        body: file,
      }
    )
    if (!res.ok) {
      let j = null
      try { j = await res.json() } catch (e) { /* ignore */ }
      return { ok: false, error: (j && (j.message || j.error)) || 'Upload failed (' + res.status + ')' }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: 'Network error while uploading — check your connection.' }
  }
}

function blantyreToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Blantyre' })
}

function daysLeft(dateStr) {
  if (!dateStr) return null
  // accepts both '2026-12-15' and full timestamps like '2026-12-15T13:38:06+00:00'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return null
  const today = new Date()
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((a - b) / 86400000)
}

function fmtDate(s) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Turns the database "period_months" into the label the agent sees:
// null = one-time, 1 = month, 3 = quarter, 6 = 6 months, 12 = year.
function periodLabel(months) {
  const m = months == null ? null : Number(months)
  if (m === null || !Number.isFinite(m)) return 'one-time'
  if (m === 1) return 'month'
  if (m === 3) return 'quarter'
  if (m === 6) return '6 months'
  if (m === 12) return 'year'
  return m + ' months'
}

function chipFor(status) {
  return CHIP[status] || 'ap-chip'
}

// On screen the key shows only its front part. The full key comes out
// with the Show button or goes to the clipboard with Copy.
function maskCode(code) {
  if (!code) return ''
  const parts = String(code).split('-')
  if (parts.length >= 4) return parts[0] + '-' + parts[1] + '-••••-••••'
  if (parts.length === 3) return parts[0] + '-' + parts[1] + '-••••'
  if (String(code).length > 9) return String(code).slice(0, 7) + '••••'
  return code
}

function expiryChip(l) {
  if (l.status === 'revoked') return { cls: 'ap-chip ap-chip-bad', txt: 'Revoked' }
  const n = daysLeft(l.expires_at)
  if (n === null) return { cls: 'ap-chip', txt: 'No expiry' }
  if (n <= 0) return { cls: 'ap-chip ap-chip-bad', txt: 'Expired' }
  if (n <= 7) return { cls: 'ap-chip ap-chip-bad', txt: n + ' day' + (n === 1 ? '' : 's') + ' left' }
  if (n <= 30) return { cls: 'ap-chip ap-chip-wait', txt: n + ' days left' }
  return { cls: 'ap-chip ap-chip-ok', txt: n + ' days left' }
}

function fileExt(f) {
  const m = /\.([a-z0-9]+)$/i.exec((f && f.name) || '')
  return m ? m[1].toLowerCase() : 'jpg'
}

export default function AgentDashboard() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('home')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(null) // { ok, text }
  const [copiedId, setCopiedId] = useState(null)
  const [revealedId, setRevealedId] = useState(null)

  const [sel, setSel] = useState(null)
  const [client, setClient] = useState(EMPTY_CLIENT)
  const [sellMsg, setSellMsg] = useState(null)

  const [pay, setPay] = useState(EMPTY_PAY)
  const [payMsg, setPayMsg] = useState(null)

  // ----- withdraw tab -----
  const [wAmount, setWAmount] = useState('')
  const [wNote, setWNote] = useState('')
  const [wMethodId, setWMethodId] = useState('') // '' = first saved, 'new' = different details
  const [wNew, setWNew] = useState(EMPTY_NEW_PAYOUT)
  const [wMsg, setWMsg] = useState(null)
  const [wBusy, setWBusy] = useState(false)

  // ----- materials tab -----
  const [matFilter, setMatFilter] = useState('all')

  // ----- bundles tab (phone number the bundle must reach) -----
  const [claimPhone, setClaimPhone] = useState('')

  // ----- onboarding (one-time MOU + ID) -----
  const sigRef = useRef(null)
  const drawingRef = useRef(false)
  const [obFiles, setObFiles] = useState({ front: null, back: null, selfie: null })
  const [obPreviews, setObPreviews] = useState({ front: null, back: null, selfie: null })
  const [sigHasInk, setSigHasInk] = useState(false)
  const [obMsg, setObMsg] = useState(null)
  const [obBusy, setObBusy] = useState(false)

  async function refresh() {
    const res = await agentDashboard()
    if (!res.ok) {
      if (res.error === 'NOT_LOGGED_IN' || /expired/i.test(res.error || '')) {
        navigate('/agents')
        return
      }
      setError(res.error || 'Something went wrong.')
      return
    }
    setError('')
    setData(res)
  }

  useEffect(() => { refresh() }, [])

  // Prefill the bundle phone: the agent's last claim number if there is
  // one, otherwise their own profile phone. Editable on every claim.
  useEffect(() => {
    if (!data) return
    const last = (data.claims || []).find((c) => c.phone_number)
    setClaimPhone((last && last.phone_number) || (data.agent && data.agent.phone) || '')
  }, [data])

  // Fresh signature pad every time the onboarding form appears
  useEffect(() => {
    if (tab !== 'claim') return
    const c = sigRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.lineWidth = 2.6
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111827'
    setSigHasInk(false)
  }, [tab, data && data.onboarding ? data.onboarding.status : 'none'])

  async function doLogout() {
    await agentLogout()
    navigate('/agents')
  }

  async function copyCode(l) {
    try {
      await navigator.clipboard.writeText(l.license_code || '')
      setCopiedId(l.id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch (e) { /* clipboard not available — agent can long-press to copy */ }
  }

  if (error && !data) {
    return (
      <div className="ap-wrap">
        <div className="ap-card ap-center">
          <h2>Could not open your portal</h2>
          <p className="ap-muted">{error}</p>
          <button className="ap-btn" onClick={() => navigate('/agents')}>Sign in again</button>
          <p className="ap-hint">
            Still stuck? <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer">Message the admin on WhatsApp</a>
          </p>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="ap-wrap">
        <p className="ap-center ap-muted">Loading your portal…</p>
      </div>
    )
  }

  const { agent, settings, earnings } = data
  const claims = data.claims || []
  const requests = data.requests || []
  const licenses = data.licenses || []
  const payments = data.payments || []
  const withdrawals = data.withdrawals || []
  const payoutMethods = data.payout_methods || []
  const materials = data.materials || []
  const onboarding = data.onboarding || null
  const available = Number(data.available_balance || 0)
  const locked = Number(data.locked_mk || 0)

  // LIVE PRICE LIST from the database (admin edits it in /admin -> Prices).
  // Falls back to the static file if the server has none yet.
  const catalog =
    Array.isArray(data.catalog) && data.catalog.length > 0
      ? data.catalog.map((p) => ({
          slug: p.slug,
          title: p.title,
          blurb: p.blurb || '',
          installationFee: Number(p.installation_fee_mk || 0),
          plans: (p.plans || []).map((pl) => ({
            name: pl.name,
            price: Number(pl.price_mk || 0),
            period: periodLabel(pl.period_months),
          })),
        }))
      : AGENT_CATALOG

  const salePct = Number(settings.sale_commission_pct == null ? 30 : settings.sale_commission_pct)
  const renewalPct = Number(settings.renewal_commission_pct == null ? 20 : settings.renewal_commission_pct)

  const month = blantyreToday().slice(0, 7)
  const today = Number(blantyreToday().slice(8, 10))
  const openDay = Number(settings.claims_open_day || 1)
  const closeDay = Number(settings.claims_close_day || 5)
  const thisClaim = claims.find((c) => c.month === month)
  const inWindow = today >= openDay && today <= closeDay

  const dataGb = Number(agent.data_gb ?? settings.default_data_gb ?? 5)
  const callsMk = Number(agent.calls_mk ?? settings.default_calls_mk ?? 5000)

  const activeLicenses = licenses.filter((l) => l.status === 'active')
  const pendingRequests = requests.filter((r) => r.status === 'pending')
  const soonest = activeLicenses
    .filter((l) => l.expires_at)
    .slice()
    .sort((a, b) => (a.expires_at < b.expires_at ? -1 : 1))[0]

  const setClientField = (e) => setClient((f) => ({ ...f, [e.target.name]: e.target.value }))
  const setPayField = (e) => setPay((f) => ({ ...f, [e.target.name]: e.target.value }))

  // ----- materials helpers -----
  function matUrl(path) {
    return (
      SUPABASE_URL.replace(/\/+$/, '') +
      '/storage/v1/object/public/materials/' +
      String(path || '').split('/').map(encodeURIComponent).join('/')
    )
  }

  const matSystems = []
  materials.forEach((m) => {
    if (!matSystems.some((s) => s.slug === m.product_slug)) {
      matSystems.push({ slug: m.product_slug, title: m.product_title })
    }
  })
  const shownMaterials = matFilter === 'all' ? materials : materials.filter((m) => m.product_slug === matFilter)

  // ----- onboarding helpers -----
  function setObFile(key, file) {
    setObFiles((f) => ({ ...f, [key]: file || null }))
    setObPreviews((p) => {
      if (p[key]) URL.revokeObjectURL(p[key])
      return { ...p, [key]: file ? URL.createObjectURL(file) : null }
    })
  }

  function sigPos(e) {
    const c = sigRef.current
    const r = c.getBoundingClientRect()
    return {
      x: (e.clientX - r.left) * (c.width / r.width),
      y: (e.clientY - r.top) * (c.height / r.height),
    }
  }

  function sigDown(e) {
    const c = sigRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    drawingRef.current = true
    const p = sigPos(e)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.01, p.y + 0.01)
    ctx.stroke()
  }

  function sigMove(e) {
    if (!drawingRef.current) return
    e.preventDefault()
    const c = sigRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    const p = sigPos(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    if (!sigHasInk) setSigHasInk(true)
  }

  function sigUp() {
    drawingRef.current = false
  }

  function sigClear() {
    const c = sigRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    setSigHasInk(false)
  }

  function canvasBlob() {
    return new Promise((resolve) => {
      const c = sigRef.current
      if (!c) return resolve(null)
      c.toBlob((b) => resolve(b), 'image/png')
    })
  }

  async function submitOnboarding(e) {
    e.preventDefault()
    if (!obFiles.front || !obFiles.back || !obFiles.selfie) {
      return setObMsg({ ok: false, text: 'Attach all three photos: ID front, ID back and a selfie holding the ID.' })
    }
    if (!sigHasInk) {
      return setObMsg({ ok: false, text: 'Draw your signature inside the box first.' })
    }
    setObBusy(true)
    setObMsg(null)
    const stamp = Date.now()
    const base = agent.agent_number
    const files = [
      ['id_front_path', obFiles.front, base + '/front-' + stamp + '.' + fileExt(obFiles.front)],
      ['id_back_path', obFiles.back, base + '/back-' + stamp + '.' + fileExt(obFiles.back)],
      ['selfie_path', obFiles.selfie, base + '/selfie-' + stamp + '.' + fileExt(obFiles.selfie)],
    ]
    const payload = {}
    for (const [key, file, path] of files) {
      const up = await storageUpload(path, file)
      if (!up.ok) {
        setObBusy(false)
        return setObMsg({ ok: false, text: up.error + ' — nothing was sent, please try again.' })
      }
      payload[key] = path
    }
    const sig = await canvasBlob()
    if (!sig) {
      setObBusy(false)
      return setObMsg({ ok: false, text: 'Could not read your signature — draw it again.' })
    }
    const sigPath = base + '/signature-' + stamp + '.png'
    const up2 = await storageUpload(sigPath, sig)
    if (!up2.ok) {
      setObBusy(false)
      return setObMsg({ ok: false, text: up2.error + ' — nothing was sent, please try again.' })
    }
    payload.signature_path = sigPath
    const r = await rpcAgent('agent_submit_onboarding', { p_payload: payload })
    setObBusy(false)
    if (!r.ok) return setObMsg({ ok: false, text: r.error })
    refresh()
  }

  // ----- withdraw helpers -----
  async function submitWithdraw(e) {
    e.preventDefault()
    const chosen = payoutMethods.length && wMethodId !== 'new' ? (wMethodId || payoutMethods[0].id) : ''
    const payload = { amount_mk: wAmount, agent_note: wNote }
    if (chosen) {
      payload.payout_method_id = chosen
    } else {
      payload.method = wNew.method
      payload.recipient_name = wNew.recipient_name
      payload.recipient_phone = wNew.recipient_phone
      payload.recipient_detail = wNew.recipient_detail
      payload.save_new = wNew.save_new
    }
    setWBusy(true)
    setWMsg(null)
    const r = await rpcAgent('agent_request_withdrawal', { p_payload: payload })
    setWBusy(false)
    if (!r.ok) return setWMsg({ ok: false, text: r.error })
    setWMsg({ ok: true, text: 'Withdrawal request sent! The Ryrach office pays you and marks it Paid — your balance clears the moment it is confirmed.' })
    setWAmount('')
    setWNote('')
    refresh()
  }

  async function deleteMethod(id) {
    const r = await rpcAgent('agent_delete_payout_method', { p_method_id: id })
    if (!r.ok) return setWMsg({ ok: false, text: r.error })
    setWMsg({ ok: true, text: 'Saved payout details deleted.' })
    refresh()
  }

  async function doClaim() {
    const phone = (claimPhone || '').trim()
    if (!phone) {
      setFlash({ ok: false, text: 'Type the phone number that should receive the bundle first.' })
      return
    }
    setBusy(true)
    setFlash(null)
    const res = await rpcAgent('agent_claim_bundle', { p_phone: phone })
    setBusy(false)
    if (res.ok) {
      setFlash({ ok: true, text: 'Claim sent — the bundle for ' + phone + ' now waits for the admin to authorise it.' })
      refresh()
    } else {
      setFlash({ ok: false, text: res.error })
    }
  }

  async function submitRequest(e) {
    e.preventDefault()
    if (!sel) return
    setBusy(true)
    setSellMsg(null)
    const res = await agentCreateRequest({
      product_slug: sel.slug,
      product_title: sel.title,
      plan_name: sel.plan.name,
      plan_price: String(sel.plan.price || ''),
      installation_fee: String(sel.installationFee || ''),
      ...client,
    })
    setBusy(false)
    if (res.ok) {
      setSellMsg({
        ok: true,
        text: 'Request sent! The admin will review it — once approved and licensed, it appears in your Licenses tab.',
      })
      setSel(null)
      setClient(EMPTY_CLIENT)
      refresh()
    } else {
      setSellMsg({ ok: false, text: res.error })
    }
  }

  async function submitPayment(e) {
    e.preventDefault()
    setBusy(true)
    setPayMsg(null)
    // Only send fields that actually have a value — empty optionals
    // are left out so the database never sees blank text.
    const payload = { kind: pay.kind, method: pay.method, amount_mk: pay.amount_mk }
    if (pay.client_name) payload.client_name = pay.client_name
    if (pay.reference) payload.reference = pay.reference
    if (pay.note) payload.note = pay.note
    if (pay.request_id) payload.request_id = pay.request_id
    const res = await agentRecordPayment(payload)
    setBusy(false)
    if (res.ok) {
      setPayMsg({ ok: true, text: 'Payment recorded. Your commission is booked the moment the admin confirms it.' })
      setPay(EMPTY_PAY)
      refresh()
    } else {
      setPayMsg({ ok: false, text: res.error })
    }
  }

  // ----- one-time onboarding gate for the Bundles tab -----
  function renderClaim() {
    const ob = onboarding
    if (!ob || ob.status === 'rejected') {
      return (
        <div>
          {ob && ob.status === 'rejected' ? (
            <div className="ap-note ap-note-bad">
              Your setup was not approved{ob.admin_note ? ' — office note: ' + ob.admin_note : ''}. Fix the problem and send it again.
            </div>
          ) : null}
          <div className="ap-card">
            <strong>One-time setup — sign the agent agreement + verify your ID</strong>
            <p className="ap-muted">
              Before you can claim monthly bundles, Ryrach Systems needs three photos and your signature
              on the agent agreement (MOU). This is asked <strong>only once</strong>.
            </p>
            <form onSubmit={submitOnboarding}>
              <label className="ap-label">1. Photo of your ID — FRONT *</label>
              <input
                className="ap-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setObFile('front', e.target.files && e.target.files[0])}
              />
              {obPreviews.front ? (
                <div className="ob-file-row"><img src={obPreviews.front} className="ob-thumb" alt="ID front" /></div>
              ) : null}

              <label className="ap-label">2. Photo of your ID — BACK *</label>
              <input
                className="ap-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setObFile('back', e.target.files && e.target.files[0])}
              />
              {obPreviews.back ? (
                <div className="ob-file-row"><img src={obPreviews.back} className="ob-thumb" alt="ID back" /></div>
              ) : null}

              <label className="ap-label">3. Selfie HOLDING your ID *</label>
              <input
                className="ap-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setObFile('selfie', e.target.files && e.target.files[0])}
              />
              {obPreviews.selfie ? (
                <div className="ob-file-row"><img src={obPreviews.selfie} className="ob-thumb" alt="Selfie with ID" /></div>
              ) : null}

              <h3 className="ap-h3">The agreement — read before signing</h3>
              <div className="ob-mou">
                <h4>MEMORANDUM OF UNDERSTANDING — RYRACH AGENT NETWORK</h4>
                <p>
                  Between <strong>Ryrach Systems</strong> (the Company) and{' '}
                  <strong>{agent.full_name}</strong> — Agent {agent.agent_number}
                  {agent.base ? ', base ' + agent.base : ''} (the Agent). Date: {fmtDate(blantyreToday())}.
                </p>
                <p><strong>1. Role.</strong> The Agent markets and sells Ryrach Systems software as an independent agent. This is not an employment contract.</p>
                <p><strong>2. Duties.</strong> Promote the systems honestly; record every client payment in this portal the same day it is received; never keep client money outside the portal; never change prices or promise features the software does not have.</p>
                <p><strong>3. Commissions.</strong> The Agent earns {salePct}% of every confirmed new-sale payment and {renewalPct}% of every confirmed renewal, withdrawn through the Withdraw tab after confirmation.</p>
                <p><strong>4. Monthly allowance.</strong> While this agreement is active, the Agent may claim the monthly bundle ({dataGb} GB data + {mk(callsMk)} calls) inside the open claim window.</p>
                <p><strong>5. Conduct.</strong> False information, keeping client money or misuse of client data pauses the account and can revoke licenses and unpaid commissions.</p>
                <p><strong>6. Confidentiality.</strong> Price lists, client details, materials and portal access stay confidential — even after this agreement ends.</p>
                <p><strong>7. Ending.</strong> Either side may end this agreement with 7 days notice. Confirmed commissions not yet withdrawn are paid out; requests still pending are cancelled.</p>
                <p><strong>8. Identity.</strong> The Agent has uploaded a valid government ID with a selfie holding it and confirms all details are true.</p>
                <p><strong>9. Law.</strong> This agreement follows the laws of Malawi.</p>
                <p>
                  Signed electronically by <strong>{agent.full_name}</strong> (Agent {agent.agent_number}) on{' '}
                  {fmtDate(blantyreToday())}. Accepted by Ryrach Systems.
                </p>
              </div>

              <label className="ap-label">4. Sign inside the box (draw with your finger) *</label>
              <canvas
                ref={sigRef}
                width={360}
                height={170}
                className="sig-pad"
                onPointerDown={sigDown}
                onPointerMove={sigMove}
                onPointerUp={sigUp}
                onPointerLeave={sigUp}
              />
              <div className="ap-actions">
                <button type="button" className="ap-btn-sm ap-btn-ghost" onClick={sigClear}>
                  Clear signature
                </button>
                <span className="ap-muted">
                  Signing as {agent.full_name} · {fmtDate(blantyreToday())}
                </span>
              </div>

              {obMsg ? (
                <div className={obMsg.ok ? 'ap-note ap-note-ok' : 'ap-note ap-note-bad'}>{obMsg.text}</div>
              ) : null}
              <button className="ap-btn" disabled={obBusy}>
                {obBusy ? 'Uploading…' : 'Send agreement + photos for approval'}
              </button>
            </form>
          </div>
        </div>
      )
    }

    if (ob.status === 'pending') {
      return (
        <div className="ap-card">
          <strong>Setup received — waiting for approval</strong>
          <p className="ap-muted">
            Your agreement and ID photos arrived on {fmtDate(ob.created_at)} (signed {fmtDate(ob.mou_signed_at)}).
            The Ryrach office is checking them. Bundle claims unlock the moment it is approved — check the Home tab.
          </p>
        </div>
      )
    }

    return (
      <div>
        <div className="ap-card">
          <strong>Your monthly allowance</strong>
          <p className="ap-big">{dataGb} GB data + {mk(callsMk)} calls</p>
          <p className="ap-muted">Claims are open day {openDay}–{closeDay} of every month, once per month.</p>

          {!thisClaim && inWindow ? (
            <div>
              <label className="ap-label">Phone number that should RECEIVE the bundle *</label>
              <input
                className="ap-input"
                inputMode="tel"
                value={claimPhone}
                onChange={(e) => setClaimPhone(e.target.value)}
                placeholder="e.g. 0999 123 456"
              />
              <p className="ap-muted">
                The data bundle is loaded straight onto this number — check it carefully. It is
                pre-filled from your profile; change it any time.
              </p>
            </div>
          ) : null}

          {thisClaim ? (
            <p>
              <span className={chipFor(thisClaim.status)}>{thisClaim.status}</span>{' '}
              Already claimed for {month}: {thisClaim.data_gb} GB + {mk(thisClaim.calls_mk)}
            </p>
          ) : inWindow ? (
            <button className="ap-btn" onClick={doClaim} disabled={busy}>
              {busy ? 'Sending…' : 'Claim my bundles for ' + month}
            </button>
          ) : (
            <p className="ap-note ap-note-wait">
              Not open yet — come back between day {openDay} and {closeDay}.
            </p>
          )}
        </div>

        <h3 className="ap-h3">Claim history</h3>
        {claims.length === 0 && <p className="ap-muted">No claims yet.</p>}
        {claims.map((c) => (
          <div key={c.id} className="ap-card ap-row">
            <div>
              <strong>{c.month}</strong> — {c.data_gb} GB + {mk(c.calls_mk)}
              {c.phone_number ? <span className="ap-muted"> · sent to {c.phone_number}</span> : null}
              {c.admin_note ? <p className="ap-muted">Admin: {c.admin_note}</p> : null}
            </div>
            <span className={chipFor(c.status)}>{c.status}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="ap-wrap">
      <style>{EXTRA_CSS}</style>

      <div className="ap-top">
        <img src="/logo.png" alt="" className="ap-logo-sm" />
        <div className="ap-top-id">
          <strong>{agent.full_name}</strong>
          <span>{agent.agent_number}{agent.base ? ' · ' + agent.base : ''}</span>
        </div>
        <button className="ap-btn-sm" onClick={refresh}>Refresh</button>
        <button className="ap-btn-sm ap-btn-ghost" onClick={doLogout}>Log out</button>
      </div>

      <div className="ap-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={'ap-tab' + (tab === t.id ? ' ap-tab-on' : '')}
            onClick={() => { setTab(t.id); setFlash(null) }}
          >
            {t.label}
            {t.id === 'claim' && (!onboarding || onboarding.status !== 'approved') ? <span className="ap-dot" /> : null}
          </button>
        ))}
      </div>

      {flash ? (
        <div className={flash.ok ? 'ap-note ap-note-ok' : 'ap-note ap-note-bad'}>{flash.text}</div>
      ) : null}

      {tab === 'home' && (
        <div>
          <div className="ap-kpis">
            <div className="ap-kpi">
              <span className="ap-kpi-n">{mk(earnings)}</span>
              <span className="ap-kpi-l">Earnings (confirmed)</span>
            </div>
            <div className="ap-kpi">
              <span className="ap-kpi-n">{mk(available)}</span>
              <span className="ap-kpi-l">Available to withdraw</span>
            </div>
            <div className="ap-kpi">
              <span className="ap-kpi-n">{activeLicenses.length}</span>
              <span className="ap-kpi-l">Active licenses</span>
            </div>
            <div className="ap-kpi">
              <span className="ap-kpi-n">{pendingRequests.length}</span>
              <span className="ap-kpi-l">Requests waiting</span>
            </div>
          </div>

          {soonest ? (
            <div className="ap-card">
              <strong>Next license expiry</strong>
              <p className="ap-muted">
                {maskCode(soonest.license_code)} · {soonest.product_title} — {soonest.client_name}
                <br />
                Expires {fmtDate(soonest.expires_at)} ({daysLeft(soonest.expires_at)} days left)
              </p>
            </div>
          ) : null}

          <div className="ap-card ap-info">
            <strong>How your month works</strong>
            <ul>
              <li><strong>Day {openDay}–{closeDay}:</strong> claim your data + call bundles (Bundles tab).</li>
              <li><strong>Sell:</strong> pick a system + plan, send the client's details — the request lands with the admin.</li>
              <li><strong>Commissions:</strong> {salePct}% of every confirmed new-sale payment, {renewalPct}% of renewals — booked automatically.</li>
              <li><strong>Withdraw:</strong> request your commissions any time from the Withdraw tab.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'claim' && renderClaim()}

      {tab === 'sell' && (
        <div>
          {!sel ? (
            <div>
              <h3 className="ap-h3">Choose a system to sell</h3>
              {catalog.map((p) => (
                <div key={p.slug} className="ap-card">
                  <strong>{p.title}</strong>
                  <p className="ap-muted">{p.blurb}</p>
                  <p>Activation fee: <strong>{mk(p.installationFee)}</strong></p>
                  <div className="ap-plans">
                    {p.plans.map((pl) => (
                      <button
                        key={pl.name}
                        className="ap-plan"
                        onClick={() => setSel({ ...p, plan: pl })}
                      >
                        {pl.name} — {mk(pl.price)}{pl.period === 'one-time' ? ' one-time' : '/' + pl.period}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form className="ap-card" onSubmit={submitRequest}>
              <button type="button" className="ap-back" onClick={() => setSel(null)}>← Change plan</button>
              <h3 className="ap-h3">{sel.title}</h3>
              <p>
                Plan: <strong>{sel.plan.name}</strong> —{' '}
                {mk(sel.plan.price)}{sel.plan.period === 'one-time' ? ' one-time' : '/' + sel.plan.period}
                <br />
                Activation fee: <strong>{mk(sel.installationFee)}</strong>
              </p>
              <label className="ap-label">Client name *</label>
              <input className="ap-input" name="client_name" value={client.client_name} onChange={setClientField} required />
              <label className="ap-label">Client organisation (school, hotel, shop…)</label>
              <input className="ap-input" name="client_org" value={client.client_org} onChange={setClientField} />
              <label className="ap-label">Client phone *</label>
              <input className="ap-input" name="client_phone" value={client.client_phone} onChange={setClientField} inputMode="tel" required />
              <label className="ap-label">Client email</label>
              <input className="ap-input" name="client_email" type="email" value={client.client_email} onChange={setClientField} />
              <label className="ap-label">Client location (town/area)</label>
              <input className="ap-input" name="client_location" value={client.client_location} onChange={setClientField} />
              <label className="ap-label">Notes for the admin</label>
              <textarea className="ap-input" name="notes" value={client.notes} onChange={setClientField} rows={3} />
              {sellMsg ? (
                <div className={sellMsg.ok ? 'ap-note ap-note-ok' : 'ap-note ap-note-bad'}>{sellMsg.text}</div>
              ) : null}
              <button className="ap-btn" disabled={busy}>{busy ? 'Sending…' : 'Send request to admin'}</button>
            </form>
          )}

          <h3 className="ap-h3">My requests</h3>
          {requests.length === 0 && <p className="ap-muted">No requests yet.</p>}
          {requests.map((r) => (
            <div key={r.id} className="ap-card ap-row">
              <div>
                <strong>{r.product_title}</strong> — {r.client_name} ({r.client_org || '—'})
                <br />
                <span className="ap-muted">{r.plan_name} · sent {fmtDate(r.created_at)}</span>
                {r.admin_note ? <p className="ap-muted">Admin: {r.admin_note}</p> : null}
              </div>
              <span className={chipFor(r.status)}>{r.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'licenses' && (
        <div>
          {licenses.length === 0 && (
            <p className="ap-muted">No licenses yet. They appear here the moment the admin approves one of your requests.</p>
          )}
          {licenses.map((l) => {
            const c = expiryChip(l)
            const shown = l.license_code
              ? (revealedId === l.id ? l.license_code : maskCode(l.license_code))
              : '(code coming)'
            return (
              <div key={l.id} className="ap-card">
                <div className="ap-row">
                  <strong className="ap-code">{shown}</strong>
                  <span className={c.cls}>{c.txt}</span>
                </div>
                <p className="ap-muted">
                  {l.product_title} — {l.client_name}{l.client_org ? ' (' + l.client_org + ')' : ''}
                  <br />
                  Started {fmtDate(l.starts_at)} ·{' '}
                  {l.expires_at
                    ? 'Expires ' + fmtDate(l.expires_at) + ' (' + daysLeft(l.expires_at) + ' days left)'
                    : 'One-time — no expiry'}
                </p>
                {l.license_code ? (
                  <div className="ap-actions">
                    <button type="button" className="ap-btn-sm" onClick={() => copyCode(l)}>
                      {copiedId === l.id ? 'Copied' : 'Copy code'}
                    </button>
                    <button
                      type="button"
                      className="ap-btn-sm ap-btn-ghost"
                      onClick={() => setRevealedId(revealedId === l.id ? null : l.id)}
                    >
                      {revealedId === l.id ? 'Hide' : 'Show'}
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {tab === 'payments' && (
        <div>
          <div className="ap-kpi ap-kpi-wide">
            <span className="ap-kpi-n">{mk(earnings)}</span>
            <span className="ap-kpi-l">Your earnings (confirmed commissions)</span>
          </div>

          {settings.payin_details ? (
            <div className="ap-card">
              <strong>Where clients pay</strong>
              <p className="ap-pre">{settings.payin_details}</p>
            </div>
          ) : null}

          <form className="ap-card" onSubmit={submitPayment}>
            <h3 className="ap-h3">Record a client payment</h3>
            <label className="ap-label">Payment type *</label>
            <select className="ap-input" name="kind" value={pay.kind} onChange={setPayField}>
              <option value="sale">New sale / installation</option>
              <option value="renewal">Subscription renewal</option>
            </select>
            <label className="ap-label">Amount paid (MK) *</label>
            <input className="ap-input" name="amount_mk" value={pay.amount_mk} onChange={setPayField} inputMode="decimal" required />
            <label className="ap-label">How the client paid *</label>
            <select className="ap-input" name="method" value={pay.method} onChange={setPayField}>
              {METHODS.map((m) => (
                <option key={m.v} value={m.v}>{m.l}</option>
              ))}
            </select>
            <label className="ap-label">Client name</label>
            <input className="ap-input" name="client_name" value={pay.client_name} onChange={setPayField} />
            <label className="ap-label">Transaction reference</label>
            <input className="ap-input" name="reference" value={pay.reference} onChange={setPayField} />
            <label className="ap-label">Link to a request (optional)</label>
            <select className="ap-input" name="request_id" value={pay.request_id} onChange={setPayField}>
              <option value="">— not linked —</option>
              {requests.map((r) => (
                <option key={r.id} value={r.id}>{r.product_title} — {r.client_name}</option>
              ))}
            </select>
            <label className="ap-label">Note</label>
            <textarea className="ap-input" name="note" value={pay.note} onChange={setPayField} rows={2} />
            {payMsg ? (
              <div className={payMsg.ok ? 'ap-note ap-note-ok' : 'ap-note ap-note-bad'}>{payMsg.text}</div>
            ) : null}
            <button className="ap-btn" disabled={busy}>{busy ? 'Saving…' : 'Record payment'}</button>
          </form>

          <h3 className="ap-h3">My payments</h3>
          {payments.length === 0 && <p className="ap-muted">No payments recorded yet.</p>}
          {payments.map((p) => (
            <div key={p.id} className="ap-card ap-row">
              <div>
                <strong>{mk(p.amount_mk)}</strong> — {p.client_name || 'client'}
                <br />
                <span className="ap-muted">
                  {p.kind === 'renewal' ? 'Renewal' : 'New sale'} ·{' '}
                  {(METHODS.find((m) => m.v === p.method) || {}).l || p.method} · {fmtDate(p.created_at)}
                </span>
                {p.status === 'confirmed' && p.commission_mk != null ? (
                  <p className="ap-earn">Your commission: {mk(p.commission_mk)} ({p.commission_rate}%)</p>
                ) : null}
                {p.note ? <p className="ap-muted">Note: {p.note}</p> : null}
              </div>
              <span className={chipFor(p.status)}>{p.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'withdraw' && (
        <div>
          <div className="ap-kpis">
            <div className="ap-kpi">
              <span className="ap-kpi-n">{mk(earnings)}</span>
              <span className="ap-kpi-l">Commissions earned</span>
            </div>
            <div className="ap-kpi">
              <span className="ap-kpi-n">{mk(locked)}</span>
              <span className="ap-kpi-l">Waiting in requests</span>
            </div>
            <div className="ap-kpi">
              <span className="ap-kpi-n">{mk(available)}</span>
              <span className="ap-kpi-l">Available now</span>
            </div>
          </div>

          {available > 0 ? (
            <form className="ap-card" onSubmit={submitWithdraw}>
              <strong>Request a withdrawal</strong>
              <label className="ap-label">Amount (MK) — up to {mk(available)}</label>
              <input
                className="ap-input"
                inputMode="decimal"
                value={wAmount}
                onChange={(e) => setWAmount(e.target.value)}
                required
              />

              {payoutMethods.length > 0 ? (
                <div>
                  <label className="ap-label">Send the money to</label>
                  {payoutMethods.map((m) => (
                    <label key={m.id} className="ob-method">
                      <input
                        type="radio"
                        name="paym"
                        checked={wMethodId !== 'new' && (wMethodId || payoutMethods[0].id) === m.id}
                        onChange={() => setWMethodId(m.id)}
                      />
                      <span>
                        <strong>{METHOD_LABEL[m.method] || m.method}</strong> — {m.recipient_name} · {m.recipient_phone}
                        {m.recipient_detail ? ' · ' + m.recipient_detail : ''}
                      </span>
                    </label>
                  ))}
                  <label className="ob-method">
                    <input
                      type="radio"
                      name="paym"
                      checked={wMethodId === 'new'}
                      onChange={() => setWMethodId('new')}
                    />
                    <span>Use different details this time…</span>
                  </label>
                </div>
              ) : (
                <p className="ap-muted" style={{ marginTop: 10 }}>
                  First withdrawal? Write where the money should be sent — you can save it for next time.
                </p>
              )}

              {(payoutMethods.length === 0 || wMethodId === 'new') ? (
                <div>
                  <label className="ap-label">How the money is sent *</label>
                  <select
                    className="ap-input"
                    value={wNew.method}
                    onChange={(e) => setWNew({ ...wNew, method: e.target.value })}
                  >
                    {METHODS.map((m) => (
                      <option key={m.v} value={m.v}>{m.l}</option>
                    ))}
                  </select>
                  <label className="ap-label">Account holder name *</label>
                  <input
                    className="ap-input"
                    value={wNew.recipient_name}
                    onChange={(e) => setWNew({ ...wNew, recipient_name: e.target.value })}
                  />
                  <label className="ap-label">Phone / account number *</label>
                  <input
                    className="ap-input"
                    inputMode="tel"
                    value={wNew.recipient_phone}
                    onChange={(e) => setWNew({ ...wNew, recipient_phone: e.target.value })}
                  />
                  <label className="ap-label">Extra details (bank name + account, town for cash…)</label>
                  <input
                    className="ap-input"
                    value={wNew.recipient_detail}
                    onChange={(e) => setWNew({ ...wNew, recipient_detail: e.target.value })}
                  />
                  <label className="ob-check">
                    <input
                      type="checkbox"
                      checked={wNew.save_new}
                      onChange={(e) => setWNew({ ...wNew, save_new: e.target.checked })}
                    />
                    <span>Save these details for next time</span>
                  </label>
                </div>
              ) : null}

              <label className="ap-label">Note for the office (optional)</label>
              <textarea
                className="ap-input"
                rows={2}
                value={wNote}
                onChange={(e) => setWNote(e.target.value)}
              />

              {wMsg ? (
                <div className={wMsg.ok ? 'ap-note ap-note-ok' : 'ap-note ap-note-bad'}>{wMsg.text}</div>
              ) : null}
              <button className="ap-btn" disabled={wBusy}>
                {wBusy ? 'Sending…' : 'Send withdrawal request'}
              </button>
            </form>
          ) : (
            <div className="ap-card">
              <strong>Nothing available to withdraw yet</strong>
              <p className="ap-muted">
                Commissions become available the moment the Ryrach office confirms your client payments.
                {locked > 0 ? ' You have ' + mk(locked) + ' waiting in requests already sent.' : ''}
              </p>
            </div>
          )}

          <h3 className="ap-h3">Where I get paid (saved)</h3>
          {payoutMethods.length === 0 && <p className="ap-muted">No saved payout details yet.</p>}
          {payoutMethods.map((m) => (
            <div key={m.id} className="ap-card ap-row">
              <div>
                <strong>{METHOD_LABEL[m.method] || m.method}</strong> — {m.recipient_name}
                <br />
                <span className="ap-muted">
                  {m.recipient_phone}{m.recipient_detail ? ' · ' + m.recipient_detail : ''}
                </span>
              </div>
              <button className="ap-btn-sm ap-btn-ghost" onClick={() => deleteMethod(m.id)}>Delete</button>
            </div>
          ))}

          <h3 className="ap-h3">My withdrawals</h3>
          {withdrawals.length === 0 && <p className="ap-muted">No withdrawals yet.</p>}
          {withdrawals.map((w) => (
            <div key={w.id} className="ap-card ap-row">
              <div>
                <strong>{mk(w.amount_mk)}</strong> — {METHOD_LABEL[w.method] || w.method}
                <br />
                <span className="ap-muted">
                  To: {w.recipient_name} · {w.recipient_phone}
                  {w.recipient_detail ? ' · ' + w.recipient_detail : ''}
                  {' · requested ' + fmtDate(w.created_at)}
                  {w.status === 'paid' && w.paid_at ? ' · paid ' + fmtDate(w.paid_at) : ''}
                </span>
                {w.agent_note ? <p className="ap-muted">Your note: {w.agent_note}</p> : null}
                {w.admin_note ? <p className="ap-muted">Office: {w.admin_note}</p> : null}
              </div>
              <span className={chipFor(w.status)}>{w.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'materials' && (
        <div>
          <p className="ap-muted">
            Flyers, price sheets, demos and audio from the Ryrach office — grouped by system.
            Open to read, download and share with clients.
          </p>

          {materials.length > 0 ? (
            <div className="ap-plans">
              <button
                className={'mat-chip' + (matFilter === 'all' ? ' mat-chip-on' : '')}
                onClick={() => setMatFilter('all')}
              >
                All systems
              </button>
              {matSystems.map((s) => (
                <button
                  key={s.slug}
                  className={'mat-chip' + (matFilter === s.slug ? ' mat-chip-on' : '')}
                  onClick={() => setMatFilter(s.slug)}
                >
                  {s.title}
                </button>
              ))}
            </div>
          ) : null}

          {shownMaterials.length === 0 && (
            <p className="ap-muted">No materials here yet — the office uploads them per system.</p>
          )}
          {shownMaterials.map((m) => (
            <div key={m.id} className="ap-card">
              <div className="ap-row">
                <div>
                  <strong>{m.title}</strong>
                  <div className="ap-muted">{m.product_title} · added {fmtDate(m.uploaded_at)}</div>
                </div>
                <span className="mat-kind">{String(m.kind || 'file').toUpperCase()}</span>
              </div>
              {m.kind === 'audio' ? (
                <audio controls src={matUrl(m.storage_path)} style={{ width: '100%', marginTop: 8 }} />
              ) : null}
              {m.kind === 'image' ? (
                <img src={matUrl(m.storage_path)} alt={m.title} className="mat-img" />
              ) : null}
              <div className="ap-actions">
                <a className="ap-btn-sm" href={matUrl(m.storage_path)} target="_blank" rel="noreferrer">
                  Read / preview
                </a>
                <a className="ap-btn-sm ap-btn-ghost" href={matUrl(m.storage_path)} download>
                  Download
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
