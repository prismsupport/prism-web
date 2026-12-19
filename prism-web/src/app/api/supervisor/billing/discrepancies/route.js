import { NextResponse } from 'next/server'
import {
  requireBillingOwner,
  loadBillingConfig,
  describeLookupFailure,
} from '@/lib/billing/billingAccess'
import { validateBillingUrl, fetchJsonSafely } from '@/lib/billing/safeFetch'
import { normalizeAccountNumber } from '@/lib/billing/matching'
import { chunk } from '@/lib/reports/reportQueries'
import {
  TOLERANCE_PCT,
  BILLS_PER_ACCOUNT,
  TEST_BILLS,
  namesMatch,
  sameText,
  classForAccountType,
  compareBills,
  summarizeRate,
} from '@/lib/billing/discrepancy'

// Live calls to the billing system can take a while
export const maxDuration = 60

const MAX_ACCOUNTS = 40
const CONCURRENCY = 5
const DEADLINE_MS = 50000
const BILL_PAGE = 100 // same page size the connection test uses

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function fail(status, error) {
  return NextResponse.json({ error }, { status })
}

// ---------------------------------------------------------------------------
// Calls to the cooperative's billing API (read-only)
// ---------------------------------------------------------------------------
async function callApi(ctx, path, options) {
  const url = `${ctx.base}${path}`
  const headers = { [ctx.headerName]: ctx.apiKey }
  let res = await fetchJsonSafely(url, headers, options)
  if (res.reason === 'network' || res.status >= 500) {
    await sleep(500)
    res = await fetchJsonSafely(url, headers, options)
  }
  return res
}

function describeProblem(res) {
  if (res.reason === 'timeout') return 'The billing system took too long to answer.'
  if (res.reason === 'network') return 'The billing system could not be reached.'
  if (res.reason === 'redirect') return 'The billing system tried to redirect the request.'
  if (res.reason === 'too_large') return 'The billing system replied with too much data.'
  if (res.status === 401 || res.status === 403) return 'The billing system rejected the API key.'
  return `The billing system gave an unexpected reply (HTTP ${res.status}).`
}

async function lookupAccount(ctx, account) {
  const res = await callApi(ctx, '/api/registration/accounts/lookup', {
    method: 'POST',
    body: { account_number: account },
  })
  if (res.status === 404) return { state: 'not_found' }
  const data = res.json?.data
  if (!res.ok || !data || typeof data !== 'object') {
    return { state: 'error', message: describeProblem(res) }
  }
  return { state: 'ok', data }
}

async function fetchBills(ctx, account) {
  const res = await callApi(ctx, `/api/accounts/${encodeURIComponent(account)}?limit=${BILL_PAGE}&offset=0`, {})
  if (res.status === 404) return { state: 'not_found' }
  if (!res.ok || !Array.isArray(res.json?.data)) {
    return { state: 'error', message: describeProblem(res) }
  }
  return { state: 'ok', rows: res.json.data, account: res.json.account || null }
}

// Runs fn on items with a few at a time. Items not started before the
// deadline are left undefined, and the run is reported as partial.
async function mapLimit(items, limit, deadline, fn) {
  const results = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next++
      if (Date.now() > deadline) return
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

// ---------------------------------------------------------------------------
// PRISM data
// ---------------------------------------------------------------------------
// { 'YYYY-MM': { residential: n, low_voltage: n, high_voltage: n } }
async function loadPublishedRates(supabase) {
  const { data, error } = await supabase
    .from('power_rates')
    .select('billing_month, consumer_class, total_rate')
    .order('billing_month', { ascending: false })
    .limit(600)
  if (error) throw new Error(error.message)

  const rates = {}
  ;(data || []).forEach((r) => {
    const ym = String(r.billing_month).slice(0, 7)
    rates[ym] = rates[ym] || {}
    rates[ym][r.consumer_class] = Number(r.total_rate)
  })
  return rates
}

// Approved links plus the consumer details needed to compare
async function loadLinkedAccounts(supabase, coopId) {
  const { data: links, error } = await supabase
    .from('consumer_bill_links')
    .select('consumer_id, account_number, is_primary')
    .eq('cooperative_id', coopId)
    .eq('status', 'approved')
    .order('is_primary', { ascending: false })
    .order('account_number', { ascending: true })
    .limit(2000)
  if (error) throw new Error(error.message)

  const consumerIds = Array.from(new Set((links || []).map((l) => l.consumer_id).filter(Boolean)))
  const people = {}

  const [userRes, consumerRes] = await Promise.all([
    Promise.all(chunk(consumerIds, 100).map((ids) => supabase.from('users').select('*').in('id', ids))),
    Promise.all(chunk(consumerIds, 100).map((ids) => supabase.from('consumer').select('*').in('profile_id', ids))),
  ])
  userRes.forEach((res) => {
    ;(res.data || []).forEach((u) => {
      people[u.id] = { ...u }
    })
  })
  consumerRes.forEach((res) => {
    ;(res.data || []).forEach((c) => {
      people[c.profile_id] = { ...people[c.profile_id], ...c }
    })
  })

  // One entry per account. If several consumers linked the same account,
  // it is also reported as a duplicate.
  const byAccount = new Map()
  ;(links || []).forEach((l) => {
    const key = normalizeAccountNumber(l.account_number)
    if (!key) return
    if (!byAccount.has(key)) byAccount.set(key, { account: l.account_number, consumerIds: [] })
    const entry = byAccount.get(key)
    if (!entry.consumerIds.includes(l.consumer_id)) entry.consumerIds.push(l.consumer_id)
  })

  return Array.from(byAccount.values()).map((entry) => ({
    account: entry.account,
    consumers: entry.consumerIds.map((id) => people[id]).filter(Boolean),
    consumerCount: entry.consumerIds.length,
  }))
}

// ---------------------------------------------------------------------------
// One linked account: who owns it, where, and what it is billed
// ---------------------------------------------------------------------------
async function checkLinkedAccount(ctx, rates, linked) {
  const issues = []
  const person = linked.consumers[0] || null
  const consumerName = person ? `${person.first_name || ''} ${person.last_name || ''}`.trim() : ''

  if (linked.consumerCount > 1) {
    issues.push({
      type: 'duplicate',
      detail: `Linked by ${linked.consumerCount} consumer accounts`,
    })
  }

  const lookup = await lookupAccount(ctx, linked.account)
  let billing = null
  let accountType = null

  if (lookup.state === 'not_found') {
    issues.push({ type: 'not_found', detail: 'This account number was not found in the billing system' })
  } else if (lookup.state === 'error') {
    issues.push({ type: 'lookup_failed', detail: lookup.message })
  } else {
    const d = lookup.data
    accountType = d.account_type
    billing = {
      name: `${d.first_name || ''} ${d.last_name || ''}`.trim(),
      barangay: d.barangay || '',
      municipality: d.municipality || '',
    }

    const nameOk = linked.consumers.some((c) => namesMatch(c.first_name, c.last_name, d.first_name, d.last_name))
    if (person && !nameOk) {
      issues.push({
        type: 'name_differs',
        detail: `PRISM: ${consumerName} · Billing: ${billing.name} (the account holder may be a family member)`,
      })
    }

    if (person?.barangay || person?.municipality) {
      const barangayOk = !person.barangay || sameText(person.barangay, d.barangay)
      const municipalityOk = !person.municipality || sameText(person.municipality, d.municipality)
      if (!barangayOk || !municipalityOk) {
        issues.push({
          type: 'location_differs',
          detail: `PRISM: ${[person.barangay, person.municipality].filter(Boolean).join(', ')} · Billing: ${[d.barangay, d.municipality].filter(Boolean).join(', ')}`,
        })
      }
    }
  }

  // Rate check
  let rate = { status: 'unavailable', classKey: null, assumedClass: false, worst: null }
  if (lookup.state === 'ok') {
    const bills = await fetchBills(ctx, linked.account)
    if (bills.state === 'ok') {
      const type = accountType || bills.account?.account_type
      const cls = classForAccountType(type)
      const items = cls.key ? compareBills(bills.rows, rates, cls.key, BILLS_PER_ACCOUNT) : []
      const summary = cls.key ? summarizeRate(items) : { status: 'no_class', worst: null }
      rate = { status: summary.status, classKey: cls.key, assumedClass: cls.assumed, worst: summary.worst }
    }
  }

  return { account: linked.account, consumerName, issues, billing, rate }
}

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------
// POST {}                        -> check the linked accounts (up to 40)
// POST { accountNumber: '...' }  -> test one account number
export async function POST(request) {
  const auth = await requireBillingOwner()
  if (!auth.ok) return fail(auth.status, auth.error)

  const body = await request.json().catch(() => ({}))
  const testAccount = String(body.accountNumber ?? '').trim()
  if (testAccount.length > 128) return fail(400, 'The account number is too long.')

  // Which linked account to start from (the page asks for the next batch each time)
  const offset = Math.max(0, Math.floor(Number(body.offset) || 0))

  const loaded = await loadBillingConfig(auth.admin, auth.cooperativeId)
  if (!loaded.configured) {
    return NextResponse.json({ ok: false, message: describeLookupFailure('not_configured') })
  }
  if (loaded.unreadable) {
    return NextResponse.json({
      ok: false,
      message: 'The saved API key could not be read. Please enter it again under Billing Integration.',
    })
  }

  const urlCheck = await validateBillingUrl(loaded.config.baseUrl)
  if (!urlCheck.ok) return NextResponse.json({ ok: false, message: urlCheck.error })

  const ctx = {
    base: urlCheck.origin,
    headerName: loaded.config.headerName,
    apiKey: loaded.config.apiKey,
  }

  let rates
  try {
    rates = await loadPublishedRates(auth.supabase)
  } catch (err) {
    return fail(500, 'Could not load the published power rates.')
  }

  const checkedAt = new Date().toISOString()

  // ---- Test one account ----
  if (testAccount) {
    const lookup = await lookupAccount(ctx, testAccount)
    if (lookup.state === 'not_found') {
      return NextResponse.json({
        ok: true,
        mode: 'test',
        checkedAt,
        tolerance: TOLERANCE_PCT,
        account: testAccount,
        found: false,
        message: 'The billing system did not find this account number.',
      })
    }
    if (lookup.state === 'error') {
      return NextResponse.json({ ok: false, message: lookup.message })
    }

    const d = lookup.data
    const bills = await fetchBills(ctx, testAccount)
    if (bills.state !== 'ok') {
      return NextResponse.json({
        ok: false,
        message: bills.state === 'not_found' ? 'The bill history was not found for this account.' : bills.message,
      })
    }

    const cls = classForAccountType(d.account_type)
    const items = cls.key ? compareBills(bills.rows, rates, cls.key, TEST_BILLS) : []

    return NextResponse.json({
      ok: true,
      mode: 'test',
      checkedAt,
      tolerance: TOLERANCE_PCT,
      account: testAccount,
      found: true,
      holder: `${d.first_name || ''} ${d.last_name || ''}`.trim(),
      location: [d.barangay, d.municipality].filter(Boolean).join(', '),
      accountType: d.account_type,
      classKey: cls.key,
      assumedClass: cls.assumed,
      items,
    })
  }

  // ---- Check the linked accounts ----
  let linked
  try {
    linked = await loadLinkedAccounts(auth.supabase, auth.cooperativeId)
  } catch (err) {
    return fail(500, 'Could not load the linked consumer accounts.')
  }

  const toCheck = linked.slice(offset, offset + MAX_ACCOUNTS)
  const deadline = Date.now() + DEADLINE_MS
  const results = await mapLimit(toCheck, CONCURRENCY, deadline, (item) =>
    checkLinkedAccount(ctx, rates, item)
  )
  const done = results.filter(Boolean)

  const has = (r, type) => r.issues.some((i) => i.type === type)
  const rateCount = (status) => done.filter((r) => r.rate.status === status).length

  const totals = {
    linked: linked.length,
    checked: done.length,
    notFound: done.filter((r) => has(r, 'not_found')).length,
    nameDiffers: done.filter((r) => has(r, 'name_differs')).length,
    locationDiffers: done.filter((r) => has(r, 'location_differs')).length,
    duplicates: done.filter((r) => has(r, 'duplicate')).length,
    lookupFailed: done.filter((r) => has(r, 'lookup_failed')).length,
    ratesWithin: rateCount('within'),
    ratesAbove: rateCount('above'),
    ratesBelow: rateCount('below'),
    ratesNoPublished: rateCount('no_rate'),
    ratesNoUsage: rateCount('no_usage'),
  }

  const flagged = done
    .filter((r) => r.issues.length > 0 || r.rate.status === 'above' || r.rate.status === 'below')
    .slice(0, 200)

  const { data: settings } = await auth.admin
    .from('cooperative_settings')
    .select('billing_last_tested_at, billing_last_test_status')
    .eq('cooperative_id', auth.cooperativeId)
    .maybeSingle()

  return NextResponse.json({
    ok: true,
    mode: 'linked',
    checkedAt,
    tolerance: TOLERANCE_PCT,
    partial: done.length < toCheck.length,
    nextOffset: offset + done.length < linked.length ? offset + done.length : null,
    batchSize: MAX_ACCOUNTS,
    connection: {
      status: settings?.billing_last_test_status ?? null,
      testedAt: settings?.billing_last_tested_at ?? null,
    },
    totals,
    flagged,
  })
}