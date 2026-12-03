// ============================================================
// RYRACH SYSTEMS - ADMIN CONTROL PANEL (complete rewrite)
//
// Tabs: Applications / Leads / Agents / Bundles / Requests /
//       Withdrawals / Payments / Materials / Onboarding /
//       Prices / Settings
//
// The email + password card is your Supabase login - that login
// is what unlocks every admin tool here (create agents, approve
// requests, confirm payments, pay withdrawals, upload materials,
// approve agent agreements, edit prices, change settings).
//
// Editing PRICES or SETTINGS here only writes to your database.
// It never touches GitHub or Netlify, and the agents' Sell tab
// shows the new prices the moment they press Refresh.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { supabase, SUPABASE_READY } from '../lib/supabase.js'

const APP_STATUSES = ['new', 'reviewing', 'shortlisted', 'interview', 'rejected', 'hired']
const LEAD_STATUSES = ['new', 'contacted', 'won', 'lost']

const TABS = [
  { id: 'applications', label: 'Applications' },
  { id: 'leads', label: 'Leads' },
  { id: 'agents', label: 'Agents' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'requests', label: 'Requests' },
  { id: 'withdrawals', label: 'Withdrawals' },
  { id: 'payments', label: 'Payments' },
  { id: 'materials', label: 'Materials' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'prices', label: 'Prices' },
  { id: 'settings', label: 'Settings' },
]

const CSS = `
.adm-wrap{max-width:880px;margin:0 auto;padding:16px 14px 70px;color:#1f2937}
.adm-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.adm-top h1{font-size:22px;margin:0;color:#4c1d95}
.adm-user{font-size:12px;color:#6b7280}
.adm-tabs{display:flex;flex-wrap:wrap;gap:6px;padding-bottom:6px;margin-bottom:12px}
.adm-tab{white-space:nowrap;border:1px solid #ddd6fe;background:#fff;color:#4c1d95;border-radius:999px;padding:7px 14px;font-size:14px;font-weight:600;cursor:pointer}
.adm-tab.adm-tab-on{background:#4c1d95;color:#fff;border-color:#4c1d95}
.adm-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 1px 2px rgba(0,0,0,.05)}
.adm-row{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}
.adm-grow{flex:1;min-width:0;cursor:pointer}
.adm-muted{color:#6b7280;font-size:13px;margin-top:2px}
.adm-tag{background:#f3f0ff;color:#4c1d95;border-radius:6px;padding:2px 7px;font-size:12px;font-weight:700}
.adm-chip{border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;background:#f3f4f6;color:#374151;white-space:nowrap}
.adm-chip-ok{background:#dcfce7;color:#166534}
.adm-chip-wait{background:#fef9c3;color:#854d0e}
.adm-chip-bad{background:#fee2e2;color:#991b1b}
.adm-select{border:1px solid #d1d5db;border-radius:8px;padding:6px 8px;font-size:14px;background:#fff}
.adm-detail{border-top:1px dashed #e5e7eb;margin-top:10px;padding-top:10px;font-size:14px}
.adm-kv{margin:3px 0;word-break:break-word}
.adm-label{display:block;font-size:12px;font-weight:700;color:#4b5563;margin:10px 0 4px}
.adm-input{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:9px 10px;font-size:15px;background:#fff}
.adm-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.adm-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.adm-btn{background:#4c1d95;color:#fff;border:none;border-radius:10px;padding:9px 14px;font-size:14px;font-weight:600;cursor:pointer}
.adm-btn-ghost{background:#f5f3ff;color:#4c1d95;border:1px solid #ddd6fe}
.adm-btn-sm{background:#f5f3ff;color:#4c1d95;border:1px solid #ddd6fe;border-radius:8px;padding:7px 10px;font-size:13px;font-weight:600;cursor:pointer}
.adm-msg{border-radius:12px;padding:10px 12px;font-size:14px;margin-bottom:12px;word-break:break-word}
.adm-msg-ok{background:#dcfce7;color:#166534}
.adm-msg-bad{background:#fee2e2;color:#991b1b}
.adm-created{border:2px solid #4c1d95;background:#f5f3ff}
.adm-created-line{font-size:17px;margin:8px 0}
.adm-subform{border:1px dashed #c4b5fd;border-radius:12px;padding:12px;margin-top:10px;background:#faf5ff}
.adm-plan-row{display:grid;grid-template-columns:2fr 1.2fr 1fr;gap:6px;align-items:center;margin-bottom:6px}
.adm-plan-actions{display:flex;gap:6px;margin-top:4px}
.adm-login{max-width:380px;margin:40px auto 20px}
.adm-center{text-align:center}
.adm-h3{font-size:16px;margin:16px 0 8px;color:#4c1d95}
.adm-note{font-size:13px;color:#6b7280;margin:8px 0}
.adm-kpi{background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:10px 14px;margin-bottom:12px}
.adm-kpi strong{color:#4c1d95}
textarea.adm-input{resize:vertical}
`

function fmtDate(s) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtMK(n) {
  const v = Number(n)
  return 'MK ' + (Number.isFinite(v) ? v.toLocaleString('en-MW', { maximumFractionDigits: 2 }) : '0')
}

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function periodLabel(months) {
  const m = months == null ? null : Number(months)
  if (m === null || !Number.isFinite(m)) return 'one-time'
  if (m === 1) return 'month'
  if (m === 3) return 'quarter'
  if (m === 6) return '6 months'
  if (m === 12) return 'year'
  return m + ' months'
}

function statusOptions(base, current) {
  const list = base.slice()
  if (current && !list.includes(current)) list.unshift(current)
  return list
}

function chipCls(status) {
  if (status === 'approved' || status === 'confirmed' || status === 'active' || status === 'paid') return 'adm-chip adm-chip-ok'
  if (status === 'pending') return 'adm-chip adm-chip-wait'
  if (status === 'rejected' || status === 'revoked') return 'adm-chip adm-chip-bad'
  return 'adm-chip'
}

function methodLabel(m) {
  const map = { airtel_money: 'Airtel Money', tnm_mpamba: 'TNM Mpamba', bank: 'Bank transfer', cash: 'Cash' }
  return map[m] || m || '—'
}

function kindOf(name) {
  const n = String(name || '').toLowerCase()
  if (/\.pdf$/.test(n)) return 'pdf'
  if (/\.(doc|docx|odt)$/.test(n)) return 'doc'
  if (/\.(ppt|pptx)$/.test(n)) return 'slides'
  if (/\.(mp3|wav|m4a|ogg|aac)$/.test(n)) return 'audio'
  if (/\.(png|jpe?g|webp|gif)$/.test(n)) return 'image'
  if (/\.(mp4|mov|webm)$/.test(n)) return 'video'
  return 'file'
}

export default function Admin() {
  // ----- auth -----
  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [signupMode, setSignupMode] = useState(false)
  const [authMsg, setAuthMsg] = useState(null)

  // ----- shell -----
  const [tab, setTab] = useState('applications')
  const [msg, setMsg] = useState(null) // { ok, text }
  const [loading, setLoading] = useState(false)

  // ----- data -----
  const [apps, setApps] = useState(null)
  const [leads, setLeads] = useState(null)
  const [agents, setAgents] = useState(null)
  const [lists, setLists] = useState(null) // requests / licenses / payments / claims / withdrawals / onboarding / materials
  const [products, setProducts] = useState(null)
  const [settings, setSettings] = useState(null)
  const [openId, setOpenId] = useState(null)

  // ----- agents tab -----
  const [newAgent, setNewAgent] = useState({ full_name: '', phone: '', base: '', pin: '' })
  const [created, setCreated] = useState(null) // { number, pin, name }

  // ----- requests tab: manual license keys (request id -> typed key) -----
  const [licKeys, setLicKeys] = useState({})

  // ----- admin gate: null = checking, true = admin, false = locked -----
  const [adminOk, setAdminOk] = useState(null)

  // ----- prices tab -----
  const [newProduct, setNewProduct] = useState(null) // { title, blurb, activation_fee_mk }
  const [planDraft, setPlanDraft] = useState(null) // { product_id, plan_name, price_mk, period_months }

  // ----- materials tab -----
  const [matProduct, setMatProduct] = useState('')
  const [matTitle, setMatTitle] = useState('')
  const [matBusy, setMatBusy] = useState(false)
  const matFileRef = useRef(null)

  useEffect(() => {
    document.title = 'Admin — Ryrach Systems'
    if (!SUPABASE_READY || !supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session ? data.session.user : null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s ? s.user : null))
    return () => {
      if (sub && sub.subscription && sub.subscription.unsubscribe) sub.subscription.unsubscribe()
    }
  }, [])

  // success flashes clear themselves; errors stay until the next action
  useEffect(() => {
    if (msg && msg.ok) {
      const t = setTimeout(() => setMsg(null), 6000)
      return () => clearTimeout(t)
    }
  }, [msg])

  function flash(ok, text) {
    setMsg({ ok, text })
  }

  async function callRpc(fn, args) {
    const { data, error } = await supabase.rpc(fn, args || {})
    if (error) return { ok: false, error: error.message }
    if (!data || typeof data !== 'object') return { ok: false, error: 'Empty response from the server.' }
    return data
  }

  // ---------- loaders ----------
  async function loadApps() {
    setLoading(true)
    const { data, error } = await supabase.from('applications').select('*').order('created_at', { ascending: false })
    setLoading(false)
    if (error) return flash(false, error.message)
    setApps(data || [])
  }

  async function loadLeads() {
    setLoading(true)
    const { data, error } = await supabase.from('leads').select('*').order('created_at', { ascending: false })
    setLoading(false)
    if (error) return flash(false, error.message)
    setLeads(data || [])
  }

  async function loadAgents() {
    setLoading(true)
    const r = await callRpc('admin_list_agents')
    setLoading(false)
    if (!r.ok) return flash(false, r.error || 'Could not load agents.')
    setAgents(r.agents || [])
  }

  async function loadLists() {
    setLoading(true)
    const r = await callRpc('admin_lists')
    setLoading(false)
    if (!r.ok) return flash(false, r.error || 'Could not load the lists.')
    setLists({
      requests: r.requests || [],
      licenses: r.licenses || [],
      payments: r.payments || [],
      claims: r.claims || [],
      withdrawals: r.withdrawals || [],
      onboarding: r.onboarding || [],
      materials: r.materials || [],
      products_simple: r.products_simple || [],
    })
  }

  async function loadPrices() {
    setLoading(true)
    const { data, error } = await supabase.from('products').select('*, plans(*)')
    setLoading(false)
    if (error) return flash(false, error.message)
    const arr = (data || []).map((p) => ({
      ...p,
      plans: (p.plans || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
    }))
    arr.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    setProducts(arr)
  }

  async function loadSettings() {
    setLoading(true)
    const { data, error } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle()
    setLoading(false)
    if (error) return flash(false, error.message)
    setSettings(data)
  }

  useEffect(() => {
    if (!user) return
    if (tab === 'applications') loadApps()
    if (tab === 'leads') loadLeads()
    if (tab === 'agents') loadAgents()
    if (tab === 'bundles' || tab === 'requests' || tab === 'payments' || tab === 'withdrawals' || tab === 'materials' || tab === 'onboarding') loadLists()
    if (tab === 'prices') loadPrices()
    if (tab === 'settings') loadSettings()
  }, [tab, user])

  // ADMIN GATE — decided by the DATABASE, not by this page: after any
  // login, the page asks admin_check() (the email allow-list in
  // lock-admin.sql). A non-admin account only ever sees a locked screen.
  useEffect(() => {
    if (!user) { setAdminOk(null); return }
    setAdminOk(null)
    callRpc('admin_check', {}).then((r) => setAdminOk(!!(r && r.ok)))
  }, [user])

  // ---------- auth actions ----------
  async function doAuth(e) {
    e.preventDefault()
    setAuthMsg(null)
    if (signupMode) {
      const { error } = await supabase.auth.signUp({ email, password: pw })
      if (error) {
        setAuthMsg({ ok: false, text: error.message })
      } else {
        setAuthMsg({
          ok: true,
          text: 'Account created. If Supabase asks for email confirmation, open your email, click the link, then sign in here.',
        })
        setSignupMode(false)
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
      if (error) setAuthMsg({ ok: false, text: error.message })
      else setPw('')
    }
  }

  async function doSignOut() {
    await supabase.auth.signOut()
    setUser(null)
    setTab('applications')
  }

  // ---------- applications ----------
  async function saveAppStatus(id, status) {
    const { error } = await supabase.from('applications').update({ status }).eq('id', id)
    if (error) return flash(false, error.message)
    setApps((a) => a.map((x) => (x.id === id ? { ...x, status } : x)))
    flash(true, 'Application status saved.')
  }

  async function openFile(path) {
    if (!path) return
    const { data, error } = await supabase.storage.from('submissions').createSignedUrl(path, 600)
    if (error || !data || !data.signedUrl) {
      return flash(false, (error && error.message) || 'Could not open the file.')
    }
    window.open(data.signedUrl, '_blank')
  }

  // ---------- leads ----------
  async function saveLeadStatus(id, status) {
    const { error } = await supabase.from('leads').update({ status }).eq('id', id)
    if (error) return flash(false, error.message)
    setLeads((a) => a.map((x) => (x.id === id ? { ...x, status } : x)))
    flash(true, 'Lead status saved.')
  }

  // ---------- agents ----------
  async function createAgent(e) {
    e.preventDefault()
    const r = await callRpc('admin_create_agent', {
      p_full_name: newAgent.full_name,
      p_phone: newAgent.phone || null,
      p_base: newAgent.base || null,
      p_pin: newAgent.pin || null,
    })
    if (!r.ok) return flash(false, r.error || 'Could not create the agent.')
    setCreated({ number: r.agent_number, pin: r.pin_used, name: r.full_name })
    setNewAgent({ full_name: '', phone: '', base: '', pin: '' })
    flash(true, 'Agent created — write the number and PIN down.')
    loadAgents()
  }

  async function toggleAgent(ag) {
    const r = await callRpc('admin_update_agent', { p_agent_number: ag.agent_number, p_active: !ag.active })
    if (!r.ok) return flash(false, r.error || 'Could not update the agent.')
    flash(true, ag.active ? ag.full_name + ' paused.' : ag.full_name + ' active again.')
    loadAgents()
  }

  async function resetPin(ag) {
    const p = window.prompt('New PIN for ' + ag.full_name + ' (4 to 6 digits):')
    if (p === null) return
    const t = p.trim()
    if (!/^[0-9]{4,6}$/.test(t)) return flash(false, 'The PIN must be 4 to 6 digits.')
    const r = await callRpc('admin_update_agent', { p_agent_number: ag.agent_number, p_pin: t })
    if (!r.ok) return flash(false, r.error || 'Could not change the PIN.')
    flash(true, 'PIN changed to ' + t + ' — send it to ' + ag.full_name + '.')
  }

  async function editAllowance(ag) {
    const gb = window.prompt(
      'Monthly data GB for ' + ag.full_name + ' (leave empty to use the default):',
      ag.data_gb != null ? String(ag.data_gb) : ''
    )
    if (gb === null) return
    const calls = window.prompt(
      'Monthly call allowance in MK (leave empty to use the default):',
      ag.calls_mk != null ? String(ag.calls_mk) : ''
    )
    if (calls === null) return
    const gbn = gb.trim() === '' ? -1 : Number(gb.trim())
    const callsn = calls.trim() === '' ? -1 : Number(calls.trim())
    if (!Number.isFinite(gbn) || !Number.isFinite(callsn)) return flash(false, 'Numbers only, please.')
    const r = await callRpc('admin_update_agent', {
      p_agent_number: ag.agent_number,
      p_data_gb: gbn,
      p_calls_mk: callsn,
    })
    if (!r.ok) return flash(false, r.error || 'Could not save the allowance.')
    flash(true, 'Allowance saved (empty = uses the Settings default).')
    loadAgents()
  }

  // ---------- bundles ----------
  async function decideClaim(c, status) {
    let note = null
    if (status === 'rejected') {
      note = window.prompt('Reason for the agent (optional):')
      if (note === null) return
    }
    const patch = { status }
    if (note && note.trim()) patch.admin_note = note.trim()
    const { error } = await supabase.from('bundle_claims').update(patch).eq('id', c.id)
    if (error) return flash(false, error.message)
    flash(true, status === 'approved' ? 'Bundle approved for ' + c.agent_name + '.' : 'Bundle rejected.')
    loadLists()
  }

  // ---------- requests + licenses ----------
  async function approveRequest(rq) {
    const manual = (licKeys[rq.id] || '').trim()
    const args = { p_request_id: rq.id }
    if (manual) args.p_license_key = manual
    const r = await callRpc('admin_approve_request', args)
    if (!r.ok) return flash(false, r.error || 'Could not approve the request.')
    flash(
      true,
      'License ' + r.license_code + ' issued' +
        (r.expires_at ? ' — expires ' + fmtDate(r.expires_at) + '.' : ' — one-time, no expiry.') +
        ' It is now in the agent\u2019s Licenses tab.'
    )
    setLicKeys((m) => ({ ...m, [rq.id]: '' }))
    loadLists()
  }

  async function changeLicenseKey(l) {
    const key = window.prompt('Type the NEW license key for this client:', l.license_code)
    if (key === null) return
    const nk = key.trim()
    if (!nk) return flash(false, 'The key cannot be empty.')
    if (nk === l.license_code) return
    const { error } = await supabase.from('licenses').update({ license_code: nk }).eq('id', l.id)
    if (error) return flash(false, error.message)
    flash(true, 'License key changed to ' + nk + '. The agent sees the new key right away.')
    loadLists()
  }

  async function rejectRequest(rq) {
    const note = window.prompt('Reason for the agent (optional):')
    if (note === null) return
    const patch = { status: 'rejected', decided_at: new Date().toISOString() }
    if (note.trim()) patch.admin_note = note.trim()
    const { error } = await supabase.from('install_requests').update(patch).eq('id', rq.id)
    if (error) return flash(false, error.message)
    flash(true, 'Request rejected.')
    loadLists()
  }

  async function toggleLicense(l) {
    const to = l.status === 'active' ? 'revoked' : 'active'
    const { error } = await supabase.from('licenses').update({ status: to }).eq('id', l.id)
    if (error) return flash(false, error.message)
    flash(true, to === 'revoked' ? 'License ' + l.license_code + ' revoked.' : 'License ' + l.license_code + ' active again.')
    loadLists()
  }

  // ---------- withdrawals ----------
  async function decideWithdrawal(w, status) {
    let note = null
    if (status === 'rejected') {
      note = window.prompt('Reason for the agent (optional — they see it):')
      if (note === null) return
    }
    const r = await callRpc('admin_set_withdrawal', {
      p_id: w.id,
      p_status: status,
      p_note: note && note.trim() ? note.trim() : null,
    })
    if (!r.ok) return flash(false, r.error || 'Could not save the decision.')
    flash(
      true,
      status === 'paid'
        ? 'Withdrawal marked PAID — ' + fmtMK(w.amount_mk) + ' to ' + w.recipient_name + '. The agent balance cleared automatically.'
        : 'Withdrawal rejected — the money goes back to the agent balance.'
    )
    loadLists()
  }

  // ---------- onboarding (MOU + ID) ----------
  async function decideOnboarding(ob, status) {
    let note = null
    if (status === 'rejected') {
      note = window.prompt('What is wrong? The agent sees this note:')
      if (note === null) return
    }
    const r = await callRpc('admin_set_onboarding', {
      p_id: ob.id,
      p_status: status,
      p_note: note && note.trim() ? note.trim() : null,
    })
    if (!r.ok) return flash(false, r.error || 'Could not save the decision.')
    flash(
      true,
      status === 'approved'
        ? ob.agent_name + ' is verified — bundle claims unlocked.'
        : 'Setup rejected — the agent can correct it and send again.'
    )
    loadLists()
  }

  async function openKyc(path) {
    if (!path) return flash(false, 'That file is missing.')
    const { data, error } = await supabase.storage.from('agent_kyc').createSignedUrl(path, 3600)
    if (error || !data || !data.signedUrl) {
      return flash(false, (error && error.message) || 'Could not open the file.')
    }
    window.open(data.signedUrl, '_blank')
  }

  // ---------- materials ----------
  function materialUrl(path) {
    const { data } = supabase.storage.from('materials').getPublicUrl(path)
    return data && data.publicUrl ? data.publicUrl : '#'
  }

  async function uploadMaterial(e) {
    e.preventDefault()
    const prod = (lists ? lists.products_simple : []).find((p) => p.slug === matProduct)
    const title = matTitle.trim()
    const file = matFileRef.current && matFileRef.current.files ? matFileRef.current.files[0] : null
    if (!prod) return flash(false, 'Choose the system this material belongs to.')
    if (!title) return flash(false, 'Give the material a name the agents will recognise.')
    if (!file) return flash(false, 'Choose the file (PDF, Word, PowerPoint, MP3 or image).')
    if (file.size > 45 * 1024 * 1024) return flash(false, 'That file is too big (over 45 MB) — use a smaller one.')
    setMatBusy(true)
    const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_')
    const path = prod.slug + '/' + Date.now() + '-' + safe
    const { error: upErr } = await supabase.storage.from('materials').upload(path, file)
    if (upErr) {
      setMatBusy(false)
      return flash(false, upErr.message)
    }
    const { error: insErr } = await supabase.from('materials').insert({
      product_slug: prod.slug,
      product_title: prod.title,
      title,
      kind: kindOf(file.name),
      storage_path: path,
    })
    setMatBusy(false)
    if (insErr) return flash(false, insErr.message)
    setMatTitle('')
    if (matFileRef.current) matFileRef.current.value = ''
    flash(true, 'Material uploaded — agents see it in their Materials tab.')
    loadLists()
  }

  async function deleteMaterial(m) {
    if (!window.confirm('Delete "' + m.title + '" for every agent?')) return
    const { error: rmErr } = await supabase.storage.from('materials').remove([m.storage_path])
    if (rmErr) {
      // the file is already gone or unreadable - still remove the row
    }
    const { error } = await supabase.from('materials').delete().eq('id', m.id)
    if (error) return flash(false, error.message)
    flash(true, 'Material deleted.')
    loadLists()
  }

  // ---------- payments ----------
  async function decidePayment(p, status) {
    const { error } = await supabase.from('payments').update({ status }).eq('id', p.id)
    if (error) return flash(false, error.message)
    flash(
      true,
      status === 'confirmed'
        ? 'Payment confirmed — the commission was booked automatically.'
        : 'Payment rejected.'
    )
    loadLists()
  }

  // ---------- prices ----------
  function patchProduct(id, patch) {
    setProducts((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  function patchPlan(pid, plid, patch) {
    setProducts((ps) =>
      ps.map((p) =>
        p.id !== pid ? p : { ...p, plans: p.plans.map((pl) => (pl.id === plid ? { ...pl, ...patch } : pl)) }
      )
    )
  }

  async function saveProduct(p) {
    const { error } = await supabase
      .from('products')
      .update({
        title: p.title,
        blurb: p.blurb || null,
        activation_fee_mk: Number(p.activation_fee_mk) || 0,
        sort_order: Number(p.sort_order) || 0,
        active: !!p.active,
      })
      .eq('id', p.id)
    if (error) return flash(false, error.message)
    flash(true, 'Saved. Agents see it on their next Refresh.')
  }

  async function toggleProduct(p) {
    patchProduct(p.id, { active: !p.active })
    const { error } = await supabase.from('products').update({ active: !p.active }).eq('id', p.id)
    if (error) return flash(false, error.message)
  }

  async function deleteProduct(p) {
    if (!window.confirm('Delete "' + p.title + '"? Its price plans are deleted with it.')) return
    const { error } = await supabase.from('products').delete().eq('id', p.id)
    if (error) return flash(false, error.message)
    flash(true, 'System deleted.')
    loadPrices()
  }

  async function addProduct(e) {
    e.preventDefault()
    const title = newProduct.title.trim()
    if (!title) return
    const taken = new Set((products || []).map((p) => p.slug))
    let slug = slugify(title) || 'system'
    const base = slug
    let n = 2
    while (taken.has(slug)) {
      slug = base + '-' + n
      n += 1
    }
    const { data, error } = await supabase
      .from('products')
      .insert({
        slug,
        title,
        blurb: newProduct.blurb.trim() || null,
        activation_fee_mk: Number(newProduct.activation_fee_mk) || 0,
        sort_order: (products || []).length + 1,
        active: true,
      })
      .select('id')
      .single()
    if (error) return flash(false, error.message)
    setNewProduct(null)
    flash(true, 'System added — now add its price plans below it.')
    loadPrices()
  }

  async function savePlan(product, pl) {
    const monthsRaw = pl.period_months
    let months = null
    if (monthsRaw !== '' && monthsRaw != null) {
      months = Number(monthsRaw)
      if (!Number.isFinite(months) || months < 1 || months > 36) {
        return flash(false, 'Months must be 1 to 36 — or leave empty for a one-time payment.')
      }
    }
    const { error } = await supabase
      .from('plans')
      .update({
        plan_name: pl.plan_name,
        price_mk: Number(pl.price_mk) || 0,
        period_months: months,
        active: !!pl.active,
      })
      .eq('id', pl.id)
    if (error) return flash(false, error.message)
    flash(true, 'Price plan saved. Agents see it on their next Refresh.')
  }

  async function togglePlan(product, pl) {
    patchPlan(product.id, pl.id, { active: !pl.active })
    const { error } = await supabase.from('plans').update({ active: !pl.active }).eq('id', pl.id)
    if (error) return flash(false, error.message)
  }

  async function deletePlan(product, pl) {
    if (!window.confirm('Delete plan "' + pl.plan_name + '"?')) return
    const { error } = await supabase.from('plans').delete().eq('id', pl.id)
    if (error) return flash(false, error.message)
    setProducts((ps) =>
      ps.map((p) => (p.id !== product.id ? p : { ...p, plans: p.plans.filter((x) => x.id !== pl.id) }))
    )
    flash(true, 'Plan deleted.')
  }

  async function addPlan(e) {
    e.preventDefault()
    const prod = (products || []).find((p) => p.id === planDraft.product_id)
    let months = null
    if (planDraft.period_months !== '' && planDraft.period_months != null) {
      months = Number(planDraft.period_months)
      if (!Number.isFinite(months) || months < 1 || months > 36) {
        return flash(false, 'Months must be 1 to 36 — or leave empty for a one-time payment.')
      }
    }
    const { error } = await supabase
      .from('plans')
      .insert({
        product_id: planDraft.product_id,
        plan_name: planDraft.plan_name.trim(),
        price_mk: Number(planDraft.price_mk) || 0,
        period_months: months,
        sort_order: (prod && prod.plans ? prod.plans.length : 0) + 1,
        active: true,
      })
    if (error) return flash(false, error.message)
    setPlanDraft(null)
    flash(true, 'Price plan added.')
    loadPrices()
  }

  // ---------- settings ----------
  function patchSettings(patch) {
    setSettings((s) => ({ ...s, ...patch }))
  }

  async function saveSettings(e) {
    e.preventDefault()
    const num = (v, d) => {
      const n = Number(v)
      return Number.isFinite(n) && v !== '' && v != null ? n : d
    }
    const { error } = await supabase
      .from('app_settings')
      .update({
        sale_commission_pct: num(settings.sale_commission_pct, 30),
        renewal_commission_pct: num(settings.renewal_commission_pct, 20),
        claims_open_day: num(settings.claims_open_day, 1),
        claims_close_day: num(settings.claims_close_day, 5),
        default_data_gb: num(settings.default_data_gb, 10),
        default_calls_mk: num(settings.default_calls_mk, 20000),
        payin_details: settings.payin_details || null,
      })
      .eq('id', 1)
    if (error) return flash(false, error.message)
    flash(true, 'Settings saved.')
  }

  // ============================================================
  // RENDER
  // ============================================================
  if (!SUPABASE_READY || !supabase) {
    return (
      <div className="adm-wrap">
        <style>{CSS}</style>
        <div className="adm-card">
          <strong>Supabase is not connected.</strong>
          <p className="adm-muted">Check src/lib/supabase.js — the URL and key must be filled in.</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="adm-wrap">
        <style>{CSS}</style>
        <div className="adm-card adm-login">
          <h1 style={{ marginTop: 0, color: '#4c1d95', fontSize: 20 }}>Ryrach Admin</h1>
          <p className="adm-muted">
            Sign in with your admin email + password. This login is what unlocks the admin tools.
          </p>
          <form onSubmit={doAuth}>
            <label className="adm-label">Email</label>
            <input className="adm-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <label className="adm-label">Password</label>
            <input className="adm-input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} required />
            {authMsg ? (
              <div className={'adm-msg ' + (authMsg.ok ? 'adm-msg-ok' : 'adm-msg-bad')}>{authMsg.text}</div>
            ) : null}
            <div className="adm-actions">
              <button className="adm-btn" type="submit">
                {signupMode ? 'Create admin account' : 'Sign in'}
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-ghost"
                onClick={() => {
                  setSignupMode(!signupMode)
                  setAuthMsg(null)
                }}
              >
                {signupMode ? 'I already have an account' : 'First time? Create admin account'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (adminOk === null) {
    return (
      <div className="adm-wrap">
        <style>{CSS}</style>
        <p className="adm-muted" style={{ textAlign: 'center', marginTop: 48 }}>Checking your admin access…</p>
      </div>
    )
  }

  if (adminOk === false) {
    return (
      <div className="adm-wrap">
        <style>{CSS}</style>
        <div className="adm-card adm-login">
          <h1 style={{ marginTop: 0, color: '#b91c1c', fontSize: 20 }}>Not an admin</h1>
          <p className="adm-muted">
            You are signed in as <strong>{user.email}</strong>, but this email is not on the admin
            list — the dashboard stays locked and the database refuses every change.
          </p>
          <p className="adm-muted">
            To make this account an admin, the owner adds the email in Supabase →
            Table Editor → <strong>admin_emails</strong>. Or sign out and use the listed admin Gmail.
          </p>
          <div className="adm-actions">
            <button className="adm-btn" onClick={doSignOut}>Sign out</button>
          </div>
        </div>
      </div>
    )
  }

  const pendingPayments = lists ? lists.payments.filter((p) => p.status === 'pending') : []
  const confirmedPayments = lists ? lists.payments.filter((p) => p.status === 'confirmed') : []
  const totalCommission = confirmedPayments.reduce((s, p) => s + Number(p.commission_mk || 0), 0)
  const pendingWithdrawals = lists ? lists.withdrawals.filter((w) => w.status === 'pending') : []
  const pendingWTotal = pendingWithdrawals.reduce((s, w) => s + Number(w.amount_mk || 0), 0)
  const pendingOnboarding = lists ? lists.onboarding.filter((o) => o.status === 'pending') : []

  return (
    <div className="adm-wrap">
      <style>{CSS}</style>

      <div className="adm-top">
        <div>
          <h1>Ryrach Admin</h1>
          <span className="adm-user">{user.email}</span>
        </div>
        <button className="adm-btn adm-btn-ghost" onClick={doSignOut}>Sign out</button>
      </div>

      <div className="adm-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={'adm-tab' + (tab === t.id ? ' adm-tab-on' : '')}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg ? <div className={'adm-msg ' + (msg.ok ? 'adm-msg-ok' : 'adm-msg-bad')}>{msg.text}</div> : null}
      {loading ? <p className="adm-muted">Loading…</p> : null}

      {/* ---------------- APPLICATIONS ---------------- */}
      {tab === 'applications' && (
        <div>
          {(apps || []).length === 0 && !loading ? <p className="adm-muted">No applications yet.</p> : null}
          {(apps || []).map((a) => (
            <div className="adm-card" key={a.id}>
              <div className="adm-row">
                <div className="adm-grow" onClick={() => setOpenId(openId === a.id ? null : a.id)}>
                  <strong>{a.full_name}</strong> <span className="adm-tag">{a.position}</span>
                  <div className="adm-muted">
                    {fmtDate(a.created_at)}
                    {a.preferred_office ? ' · ' + a.preferred_office : ''}
                    {a.years ? ' · ' + a.years + ' yrs' : ''}
                  </div>
                </div>
                <select
                  className="adm-select"
                  value={a.status || 'new'}
                  onChange={(e) => saveAppStatus(a.id, e.target.value)}
                >
                  {statusOptions(APP_STATUSES, a.status).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              {openId === a.id && (
                <div className="adm-detail">
                  {a.email ? <div className="adm-kv"><strong>Email:</strong> {a.email}</div> : null}
                  {a.phone ? <div className="adm-kv"><strong>Phone:</strong> {a.phone}</div> : null}
                  {a.location ? <div className="adm-kv"><strong>Location:</strong> {a.location}</div> : null}
                  {a.portfolio ? <div className="adm-kv"><strong>Portfolio:</strong> {a.portfolio}</div> : null}
                  {a.cover_letter ? <p><strong>Cover letter:</strong><br />{a.cover_letter}</p> : null}
                  {a.additional ? <p><strong>Additional:</strong><br />{a.additional}</p> : null}
                  <div className="adm-actions">
                    {a.cv_path ? (
                      <button className="adm-btn" onClick={() => openFile(a.cv_path)}>Open CV</button>
                    ) : null}
                    {a.academics_path ? (
                      <button className="adm-btn" onClick={() => openFile(a.academics_path)}>Open documents</button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- LEADS ---------------- */}
      {tab === 'leads' && (
        <div>
          {(leads || []).length === 0 && !loading ? <p className="adm-muted">No leads yet.</p> : null}
          {(leads || []).map((ld) => (
            <div className="adm-card" key={ld.id}>
              <div className="adm-row">
                <div className="adm-grow" onClick={() => setOpenId(openId === ld.id ? null : ld.id)}>
                  <strong>{ld.kind}</strong>
                  <div className="adm-muted">{fmtDate(ld.created_at)}</div>
                </div>
                <select
                  className="adm-select"
                  value={ld.status || 'new'}
                  onChange={(e) => saveLeadStatus(ld.id, e.target.value)}
                >
                  {statusOptions(LEAD_STATUSES, ld.status).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              {openId === ld.id && (
                <div className="adm-detail">
                  {Object.entries(ld.payload || {}).map(([k, v]) => (
                    <div className="adm-kv" key={k}>
                      <strong>{k}:</strong>{' '}
                      {v === null || v === undefined || v === '' ? '—' : String(v)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- AGENTS ---------------- */}
      {tab === 'agents' && (
        <div>
          {created ? (
            <div className="adm-card adm-created">
              <strong>New agent created — send this to {created.name}:</strong>
              <p className="adm-created-line">
                Agent number: <strong>{created.number}</strong> &nbsp;·&nbsp; PIN: <strong>{created.pin}</strong>
              </p>
              <p className="adm-muted">
                The agent signs in at your website /agents with this number and PIN. Anyone who has them can act
                as this agent, so send them privately.
              </p>
              <button className="adm-btn adm-btn-ghost" onClick={() => setCreated(null)}>Hide this</button>
            </div>
          ) : null}

          <form className="adm-card" onSubmit={createAgent}>
            <strong>Add an agent</strong>
            <label className="adm-label">Full name *</label>
            <input
              className="adm-input"
              value={newAgent.full_name}
              onChange={(e) => setNewAgent({ ...newAgent, full_name: e.target.value })}
              required
            />
            <label className="adm-label">Phone (WhatsApp)</label>
            <input
              className="adm-input"
              inputMode="tel"
              value={newAgent.phone}
              onChange={(e) => setNewAgent({ ...newAgent, phone: e.target.value })}
            />
            <label className="adm-label">Base / town</label>
            <input
              className="adm-input"
              value={newAgent.base}
              onChange={(e) => setNewAgent({ ...newAgent, base: e.target.value })}
            />
            <label className="adm-label">PIN (4–6 digits — leave empty and the system invents one)</label>
            <input
              className="adm-input"
              inputMode="numeric"
              value={newAgent.pin}
              onChange={(e) => setNewAgent({ ...newAgent, pin: e.target.value })}
            />
            <div className="adm-actions">
              <button className="adm-btn" type="submit">Create agent</button>
            </div>
          </form>

          {(agents || []).length === 0 && !loading ? <p className="adm-muted">No agents yet.</p> : null}
          {(agents || []).map((ag) => (
            <div className="adm-card" key={ag.agent_number}>
              <div className="adm-row">
                <div>
                  <strong>{ag.full_name}</strong> <span className="adm-tag">{ag.agent_number}</span>
                  <div className="adm-muted">
                    {ag.phone || 'no phone'}{ag.base ? ' · ' + ag.base : ''}
                  </div>
                  <div className="adm-muted">
                    {ag.licenses} license{ag.licenses === 1 ? '' : 's'} · earned {fmtMK(ag.earnings_mk)} ·
                    waiting {fmtMK(ag.pending_mk)}
                    {ag.data_gb != null ? ' · ' + ag.data_gb + ' GB personal' : ''}
                    {ag.calls_mk != null ? ' · ' + fmtMK(ag.calls_mk) + ' calls personal' : ''}
                  </div>
                  <div className="adm-muted">
                    Agreement:{' '}
                    {ag.onboarding_status === 'approved'
                      ? 'verified'
                      : ag.onboarding_status === 'pending'
                        ? 'sent — waiting for your check (Onboarding tab)'
                        : ag.onboarding_status === 'rejected'
                          ? 'rejected — agent can send again'
                          : 'not started (agent signs before the next bundle claim)'}
                  </div>
                </div>
                <span className={'adm-chip ' + (ag.active ? 'adm-chip-ok' : 'adm-chip-bad')}>
                  {ag.active ? 'active' : 'paused'}
                </span>
              </div>
              <div className="adm-actions">
                <button className="adm-btn" onClick={() => toggleAgent(ag)}>
                  {ag.active ? 'Pause' : 'Resume'}
                </button>
                <button className="adm-btn adm-btn-ghost" onClick={() => resetPin(ag)}>Reset PIN</button>
                <button className="adm-btn adm-btn-ghost" onClick={() => editAllowance(ag)}>Allowance</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------------- BUNDLES ---------------- */}
      {tab === 'bundles' && (
        <div>
          <p className="adm-note">
            Agents claim their monthly data + call bundle between the days you set in Settings. Every claim
            shows the phone number the bundle must be sent to. Claims only appear once their agreement +
            ID check is approved (Onboarding tab). Approve to release it.
          </p>
          {(lists ? lists.claims : []).length === 0 && !loading ? <p className="adm-muted">No bundle claims yet.</p> : null}
          {(lists ? lists.claims : []).map((c) => (
            <div className="adm-card" key={c.id}>
              <div className="adm-row">
                <div>
                  <strong>{c.agent_name}</strong> <span className="adm-tag">{c.agent_number}</span>
                  <div className="adm-muted">
                    {c.month} · {c.data_gb} GB + {fmtMK(c.calls_mk)} calls · {fmtDate(c.claimed_at)}
                  </div>
                  {c.phone_number ? (
                    <div className="adm-muted">
                      Send bundle to: <strong>{c.phone_number}</strong>
                    </div>
                  ) : null}
                  {c.admin_note ? <div className="adm-muted">Note: {c.admin_note}</div> : null}
                </div>
                <span className={chipCls(c.status)}>{c.status}</span>
              </div>
              {c.status === 'pending' ? (
                <div className="adm-actions">
                  <button className="adm-btn" onClick={() => decideClaim(c, 'approved')}>Approve</button>
                  <button className="adm-btn adm-btn-ghost" onClick={() => decideClaim(c, 'rejected')}>Reject</button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- REQUESTS ---------------- */}
      {tab === 'requests' && (
        <div>
          {(lists ? lists.requests : []).length === 0 && !loading ? <p className="adm-muted">No install requests yet.</p> : null}
          {(lists ? lists.requests : []).map((rq) => (
            <div className="adm-card" key={rq.id}>
              <div className="adm-row">
                <div>
                  <strong>{rq.product_title}</strong> <span className="adm-tag">{rq.plan_name}</span>
                  <div className="adm-muted">
                    {rq.client_name}{rq.client_org ? ' (' + rq.client_org + ')' : ''} · {rq.client_phone || ''}
                    {rq.client_location ? ' · ' + rq.client_location : ''}
                  </div>
                  <div className="adm-muted">
                    by {rq.agent_name} ({rq.agent_number}) · {fmtMK(rq.plan_price_mk)} +{' '}
                    {fmtMK(rq.installation_fee_mk)} activation · {fmtDate(rq.created_at)}
                  </div>
                  {rq.notes ? <div className="adm-muted">Notes: {rq.notes}</div> : null}
                  {rq.admin_note ? <div className="adm-muted">Your note: {rq.admin_note}</div> : null}
                  {rq.status === 'approved' && rq.license_code ? (
                    <div className="adm-muted">License: <strong>{rq.license_code}</strong></div>
                  ) : null}
                </div>
                <span className={chipCls(rq.status)}>{rq.status}</span>
              </div>
              {rq.status === 'pending' ? (
                <div>
                  <div className="adm-actions">
                    <input
                      className="adm-input"
                      style={{ maxWidth: 360 }}
                      placeholder="License key (leave empty = auto-generate)"
                      value={licKeys[rq.id] || ''}
                      onChange={(e) => setLicKeys((m) => ({ ...m, [rq.id]: e.target.value }))}
                    />
                  </div>
                  <div className="adm-actions">
                    <button className="adm-btn" onClick={() => approveRequest(rq)}>Approve + issue license</button>
                    <button className="adm-btn adm-btn-ghost" onClick={() => rejectRequest(rq)}>Reject</button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}

          <h2 className="adm-h3">Licenses issued</h2>
          {(lists ? lists.licenses : []).length === 0 && !loading ? <p className="adm-muted">No licenses yet.</p> : null}
          {(lists ? lists.licenses : []).map((l) => (
            <div className="adm-card" key={l.id}>
              <div className="adm-row">
                <div>
                  <strong>{l.license_code}</strong>
                  <div className="adm-muted">
                    {l.product_title} · {l.client_name}{l.client_org ? ' (' + l.client_org + ')' : ''}
                  </div>
                  <div className="adm-muted">
                    by {l.agent_name} ({l.agent_number}) · started {fmtDate(l.starts_at)} ·{' '}
                    {l.expires_at ? 'expires ' + fmtDate(l.expires_at) : 'one-time, no expiry'}
                  </div>
                </div>
                <span className={chipCls(l.status)}>{l.status}</span>
              </div>
              <div className="adm-actions">
                <button className="adm-btn adm-btn-ghost" onClick={() => toggleLicense(l)}>
                  {l.status === 'active' ? 'Revoke' : 'Restore'}
                </button>
                <button className="adm-btn adm-btn-ghost" onClick={() => changeLicenseKey(l)}>
                  Change key
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------------- WITHDRAWALS ---------------- */}
      {tab === 'withdrawals' && (
        <div>
          <p className="adm-note">
            Agents withdraw their confirmed commissions here. Send the money by Airtel Money, TNM Mpamba or bank
            using the details shown, then tap <strong>Confirm paid</strong> — the amount clears from the agent
            balance automatically. Rejecting sends the money back to their balance.
          </p>
          {pendingWithdrawals.length > 0 ? (
            <div className="adm-kpi">
              <strong>{pendingWithdrawals.length}</strong> request{pendingWithdrawals.length === 1 ? '' : 's'} waiting
              {' '}· total <strong>{fmtMK(pendingWTotal)}</strong>
            </div>
          ) : null}

          {(lists ? lists.withdrawals : []).length === 0 && !loading ? <p className="adm-muted">No withdrawal requests yet.</p> : null}
          {(lists ? lists.withdrawals : []).map((w) => (
            <div className="adm-card" key={w.id}>
              <div className="adm-row">
                <div>
                  <strong>{fmtMK(w.amount_mk)}</strong> <span className="adm-tag">{methodLabel(w.method)}</span>
                  <div className="adm-muted">
                    by {w.agent_name} ({w.agent_number}) · requested {fmtDate(w.created_at)}
                  </div>
                  <div className="adm-detail">
                    <div className="adm-kv"><strong>Send to:</strong> {w.recipient_name} — {w.recipient_phone}</div>
                    {w.recipient_detail ? <div className="adm-kv"><strong>Details:</strong> {w.recipient_detail}</div> : null}
                    {w.agent_note ? <div className="adm-kv"><strong>Agent note:</strong> {w.agent_note}</div> : null}
                  </div>
                  {w.status === 'paid' && w.paid_at ? (
                    <div className="adm-muted">Marked paid {fmtDate(w.paid_at)}</div>
                  ) : null}
                  {w.admin_note ? <div className="adm-muted">Your note: {w.admin_note}</div> : null}
                </div>
                <span className={chipCls(w.status)}>{w.status}</span>
              </div>
              {w.status === 'pending' ? (
                <div className="adm-actions">
                  <button className="adm-btn" onClick={() => decideWithdrawal(w, 'paid')}>Confirm paid</button>
                  <button className="adm-btn adm-btn-ghost" onClick={() => decideWithdrawal(w, 'rejected')}>Reject</button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- PAYMENTS ---------------- */}
      {tab === 'payments' && (
        <div>
          <div className="adm-kpi">
            <strong>{fmtMK(totalCommission)}</strong> — total commissions booked (confirmed payments).{' '}
            {pendingPayments.length} payment{pendingPayments.length === 1 ? '' : 's'} waiting for you.
          </div>

          {(lists ? lists.payments : []).length === 0 && !loading ? <p className="adm-muted">No payments recorded yet.</p> : null}
          {(lists ? lists.payments : []).map((p) => (
            <div className="adm-card" key={p.id}>
              <div className="adm-row">
                <div>
                  <strong>{fmtMK(p.amount_mk)}</strong> — {p.client_name || 'client'}
                  <div className="adm-muted">
                    {p.kind === 'renewal' ? 'Renewal' : 'New sale'} · by {p.agent_name} ({p.agent_number}) ·{' '}
                    {fmtDate(p.created_at)}
                    {p.method ? ' · ' + String(p.method).replace('_', ' ') : ''}
                    {p.reference ? ' · ref ' + p.reference : ''}
                  </div>
                  {p.note ? <div className="adm-muted">Note: {p.note}</div> : null}
                  {p.status === 'confirmed' && p.commission_mk != null ? (
                    <div className="adm-muted">
                      Commission paid to agent: <strong>{fmtMK(p.commission_mk)}</strong> ({p.commission_rate}%)
                    </div>
                  ) : null}
                </div>
                <span className={chipCls(p.status)}>{p.status}</span>
              </div>
              {p.status === 'pending' ? (
                <div className="adm-actions">
                  <button className="adm-btn" onClick={() => decidePayment(p, 'confirmed')}>
                    Confirm (commission auto)
                  </button>
                  <button className="adm-btn adm-btn-ghost" onClick={() => decidePayment(p, 'rejected')}>Reject</button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- MATERIALS ---------------- */}
      {tab === 'materials' && (
        <div>
          <p className="adm-note">
            Upload flyers, price lists, demos and audio per system (PDF, Word, PowerPoint, MP3, images — max 45 MB).
            Agents open them in their Materials tab: read in preview, download or listen. Deleting removes them
            for every agent.
          </p>

          <form className="adm-card" onSubmit={uploadMaterial}>
            <strong>Upload a material</strong>
            <label className="adm-label">System *</label>
            <select
              className="adm-select"
              value={matProduct}
              onChange={(e) => setMatProduct(e.target.value)}
              required
            >
              <option value="">— choose a system —</option>
              {(lists ? lists.products_simple : []).map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}{p.active ? '' : ' (hidden)'}
                </option>
              ))}
            </select>
            <label className="adm-label">Name the agents will see *</label>
            <input
              className="adm-input"
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              placeholder="Example: HMS one-page flyer"
              required
            />
            <label className="adm-label">File * (PDF, Word, PowerPoint, MP3, image)</label>
            <input
              className="adm-input"
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.mp3,.wav,.m4a,.ogg,.png,.jpg,.jpeg,.webp,.mp4,.mov"
              ref={matFileRef}
            />
            <div className="adm-actions">
              <button className="adm-btn" type="submit" disabled={matBusy}>
                {matBusy ? 'Uploading…' : 'Upload material'}
              </button>
            </div>
          </form>

          {(lists ? lists.materials : []).length === 0 && !loading ? <p className="adm-muted">No materials uploaded yet.</p> : null}
          {(lists ? lists.materials : []).map((m) => (
            <div className="adm-card" key={m.id}>
              <div className="adm-row">
                <div>
                  <strong>{m.title}</strong> <span className="adm-tag">{String(m.kind || 'file').toUpperCase()}</span>
                  <div className="adm-muted">
                    {m.product_title} · uploaded {fmtDate(m.uploaded_at)}
                  </div>
                </div>
              </div>
              <div className="adm-actions">
                <a
                  className="adm-btn-sm"
                  style={{ textDecoration: 'none' }}
                  href={materialUrl(m.storage_path)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open
                </a>
                <button className="adm-btn adm-btn-ghost" onClick={() => deleteMaterial(m)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------------- ONBOARDING ---------------- */}
      {tab === 'onboarding' && (
        <div>
          <p className="adm-note">
            Each agent signs the agent agreement (MOU) with a finger signature and uploads ID front, ID back and
            a selfie holding the ID — ONCE. Open each file and check the selfie really matches the ID before
            approving. Approved agents can claim monthly bundles.
          </p>
          {pendingOnboarding.length > 0 ? (
            <div className="adm-kpi">
              <strong>{pendingOnboarding.length}</strong> agent agreement{pendingOnboarding.length === 1 ? '' : 's'} waiting for your check.
            </div>
          ) : null}

          {(lists ? lists.onboarding : []).length === 0 && !loading ? <p className="adm-muted">No agent has completed the agreement yet.</p> : null}
          {(lists ? lists.onboarding : []).map((ob) => (
            <div className="adm-card" key={ob.id}>
              <div className="adm-row">
                <div>
                  <strong>{ob.agent_name}</strong> <span className="adm-tag">{ob.agent_number}</span>
                  <div className="adm-muted">
                    signed {fmtDate(ob.mou_signed_at)} · sent {fmtDate(ob.created_at)}
                  </div>
                  {ob.admin_note ? <div className="adm-muted">Note: {ob.admin_note}</div> : null}
                </div>
                <span className={chipCls(ob.status)}>{ob.status}</span>
              </div>
              <div className="adm-actions">
                <button className="adm-btn-sm" onClick={() => openKyc(ob.id_front_path)}>ID front</button>
                <button className="adm-btn-sm" onClick={() => openKyc(ob.id_back_path)}>ID back</button>
                <button className="adm-btn-sm" onClick={() => openKyc(ob.selfie_path)}>Selfie</button>
                <button className="adm-btn-sm" onClick={() => openKyc(ob.signature_path)}>Signature</button>
              </div>
              {ob.status === 'pending' ? (
                <div className="adm-actions">
                  <button className="adm-btn" onClick={() => decideOnboarding(ob, 'approved')}>Approve</button>
                  <button className="adm-btn adm-btn-ghost" onClick={() => decideOnboarding(ob, 'rejected')}>Reject</button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- PRICES ---------------- */}
      {tab === 'prices' && (
        <div>
          <p className="adm-note">
            Everything here saves straight to your database — no GitHub, no deploy. Agents see changes the moment
            they press Refresh. &quot;Months&quot; empty = one-time payment; 1 = per month; 12 = per year.
          </p>

          <div className="adm-actions" style={{ marginBottom: 12 }}>
            <button className="adm-btn" onClick={() => setNewProduct({ title: '', blurb: '', activation_fee_mk: '' })}>
              Add a system
            </button>
          </div>

          {newProduct ? (
            <form className="adm-card" onSubmit={addProduct}>
              <strong>New system</strong>
              <label className="adm-label">System name *</label>
              <input
                className="adm-input"
                value={newProduct.title}
                onChange={(e) => setNewProduct({ ...newProduct, title: e.target.value })}
                required
              />
              <label className="adm-label">Short description (the agents see this)</label>
              <input
                className="adm-input"
                value={newProduct.blurb}
                onChange={(e) => setNewProduct({ ...newProduct, blurb: e.target.value })}
              />
              <label className="adm-label">Activation / installation fee (MK)</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={newProduct.activation_fee_mk}
                onChange={(e) => setNewProduct({ ...newProduct, activation_fee_mk: e.target.value })}
              />
              <div className="adm-actions">
                <button className="adm-btn" type="submit">Save system</button>
                <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setNewProduct(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          {(products || []).length === 0 && !loading ? (
            <p className="adm-muted">No systems yet — add your first one above.</p>
          ) : null}

          {(products || []).map((p) => (
            <div className="adm-card" key={p.id}>
              <div className="adm-row">
                <input
                  className="adm-input"
                  style={{ fontWeight: 700 }}
                  value={p.title}
                  onChange={(e) => patchProduct(p.id, { title: e.target.value })}
                />
                <span className={'adm-chip ' + (p.active ? 'adm-chip-ok' : 'adm-chip-bad')}>
                  {p.active ? 'visible' : 'hidden'}
                </span>
              </div>
              <label className="adm-label">Description</label>
              <input
                className="adm-input"
                value={p.blurb || ''}
                onChange={(e) => patchProduct(p.id, { blurb: e.target.value })}
                placeholder="One line the agents will see"
              />
              <div className="adm-grid2">
                <div>
                  <label className="adm-label">Activation fee (MK)</label>
                  <input
                    className="adm-input"
                    inputMode="numeric"
                    value={p.activation_fee_mk == null ? '' : p.activation_fee_mk}
                    onChange={(e) => patchProduct(p.id, { activation_fee_mk: e.target.value })}
                  />
                </div>
                <div>
                  <label className="adm-label">Sort order</label>
                  <input
                    className="adm-input"
                    inputMode="numeric"
                    value={p.sort_order == null ? '' : p.sort_order}
                    onChange={(e) => patchProduct(p.id, { sort_order: e.target.value })}
                  />
                </div>
              </div>
              <div className="adm-actions">
                <button className="adm-btn" onClick={() => saveProduct(p)}>Save system</button>
                <button
                  className="adm-btn adm-btn-ghost"
                  onClick={() => setPlanDraft({ product_id: p.id, plan_name: '', price_mk: '', period_months: '' })}
                >
                  Add price plan
                </button>
                <button className="adm-btn adm-btn-ghost" onClick={() => toggleProduct(p)}>
                  {p.active ? 'Hide' : 'Show'}
                </button>
                <button className="adm-btn adm-btn-ghost" onClick={() => deleteProduct(p)}>Delete system</button>
              </div>

              {planDraft && planDraft.product_id === p.id ? (
                <form className="adm-subform" onSubmit={addPlan}>
                  <strong>New price plan</strong>
                  <label className="adm-label">Plan name *</label>
                  <input
                    className="adm-input"
                    value={planDraft.plan_name}
                    onChange={(e) => setPlanDraft({ ...planDraft, plan_name: e.target.value })}
                    placeholder="Monthly / 6 months / One-time"
                    required
                  />
                  <label className="adm-label">License fee (MK) *</label>
                  <input
                    className="adm-input"
                    inputMode="numeric"
                    value={planDraft.price_mk}
                    onChange={(e) => setPlanDraft({ ...planDraft, price_mk: e.target.value })}
                    required
                  />
                  <label className="adm-label">Months (leave empty = one-time payment)</label>
                  <input
                    className="adm-input"
                    inputMode="numeric"
                    value={planDraft.period_months}
                    onChange={(e) => setPlanDraft({ ...planDraft, period_months: e.target.value })}
                    placeholder="1 = monthly, 3, 6, 9, 12"
                  />
                  <div className="adm-actions">
                    <button className="adm-btn" type="submit">Add plan</button>
                    <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setPlanDraft(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}

              <label className="adm-label">Price plans</label>
              {(p.plans || []).length === 0 ? (
                <p className="adm-muted">No plans yet — agents cannot sell this system until you add one.</p>
              ) : null}
              {(p.plans || []).map((pl) => (
                <div key={pl.id}>
                  <div className="adm-plan-row">
                    <input
                      className="adm-input"
                      value={pl.plan_name}
                      onChange={(e) => patchPlan(p.id, pl.id, { plan_name: e.target.value })}
                    />
                    <input
                      className="adm-input"
                      inputMode="numeric"
                      value={pl.price_mk == null ? '' : pl.price_mk}
                      onChange={(e) => patchPlan(p.id, pl.id, { price_mk: e.target.value })}
                    />
                    <input
                      className="adm-input"
                      inputMode="numeric"
                      placeholder="months"
                      value={pl.period_months == null ? '' : pl.period_months}
                      onChange={(e) => patchPlan(p.id, pl.id, { period_months: e.target.value })}
                    />
                  </div>
                  <div className="adm-plan-actions">
                    <button className="adm-btn-sm" onClick={() => savePlan(p, pl)}>Save</button>
                    <button className="adm-btn-sm" onClick={() => togglePlan(p, pl)}>
                      {pl.active ? 'Hide' : 'Show'}
                    </button>
                    <button className="adm-btn-sm" onClick={() => deletePlan(p, pl)}>Delete</button>
                    <span className="adm-muted">
                      agents see: {pl.plan_name} — {fmtMK(pl.price_mk)}
                      {periodLabel(pl.period_months) === 'one-time' ? ' one-time' : '/' + periodLabel(pl.period_months)}
                      {pl.active ? '' : ' (hidden)'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- SETTINGS ---------------- */}
      {tab === 'settings' && settings ? (
        <form className="adm-card" onSubmit={saveSettings}>
          <strong>Commissions</strong>
          <div className="adm-grid2">
            <div>
              <label className="adm-label">New sale commission %</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.sale_commission_pct == null ? '' : settings.sale_commission_pct}
                onChange={(e) => patchSettings({ sale_commission_pct: e.target.value })}
              />
            </div>
            <div>
              <label className="adm-label">Renewal commission %</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.renewal_commission_pct == null ? '' : settings.renewal_commission_pct}
                onChange={(e) => patchSettings({ renewal_commission_pct: e.target.value })}
              />
            </div>
          </div>

          <strong style={{ display: 'block', marginTop: 14 }}>Bundle window</strong>
          <p className="adm-note">Agents can claim their monthly bundle between these days of each month.</p>
          <div className="adm-grid2">
            <div>
              <label className="adm-label">Open day of month</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.claims_open_day == null ? '' : settings.claims_open_day}
                onChange={(e) => patchSettings({ claims_open_day: e.target.value })}
              />
            </div>
            <div>
              <label className="adm-label">Close day of month</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.claims_close_day == null ? '' : settings.claims_close_day}
                onChange={(e) => patchSettings({ claims_close_day: e.target.value })}
              />
            </div>
          </div>

          <strong style={{ display: 'block', marginTop: 14 }}>Default agent allowance</strong>
          <p className="adm-note">Used for every agent, unless you set a personal one in the Agents tab.</p>
          <div className="adm-grid2">
            <div>
              <label className="adm-label">Data (GB per month)</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.default_data_gb == null ? '' : settings.default_data_gb}
                onChange={(e) => patchSettings({ default_data_gb: e.target.value })}
              />
            </div>
            <div>
              <label className="adm-label">Calls (MK per month)</label>
              <input
                className="adm-input"
                inputMode="numeric"
                value={settings.default_calls_mk == null ? '' : settings.default_calls_mk}
                onChange={(e) => patchSettings({ default_calls_mk: e.target.value })}
              />
            </div>
          </div>

          <strong style={{ display: 'block', marginTop: 14 }}>Where clients pay</strong>
          <p className="adm-note">Shown to agents in their Payments tab, so they can direct clients correctly.</p>
          <textarea
            className="adm-input"
            rows={3}
            value={settings.payin_details || ''}
            onChange={(e) => patchSettings({ payin_details: e.target.value })}
            placeholder="Example: Airtel Money 0999 000 000 — Ryrach Systems. Bank: NBS, acc 1234567."
          />

          <div className="adm-actions">
            <button className="adm-btn" type="submit">Save settings</button>
          </div>
        </form>
      ) : null}

      {tab === 'settings' && !settings && !loading ? (
        <p className="adm-muted">Could not load settings — check that the SQL was run.</p>
      ) : null}
    </div>
  )
}
