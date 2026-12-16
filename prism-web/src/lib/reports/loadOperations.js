// Operational summaries for the Reports page. Read-only, no new database objects.
// Each section is loaded on its own, so one failing section shows an error
// message there instead of blanking the whole tab.

import { fetchAll, chunk } from '@/lib/reports/reportQueries'
import { average } from '@/lib/reports/summarize'
import { getMyCooperativeId } from '@/lib/supabase/getCooperativeId'
import { computeStatus } from '@/lib/advisories/advisoryHelpers'
import { ADVISORY_CATEGORIES, categoryOf } from '@/lib/advisoryCategories'

const round1 = (v) => Math.round(v * 10) / 10

function bounds(from, to) {
  return {
    fromIso: from ? new Date(`${from}T00:00:00`).toISOString() : null,
    toIso: to ? new Date(`${to}T23:59:59.999`).toISOString() : null,
  }
}

function between(query, column, fromIso, toIso) {
  let q = query
  if (fromIso) q = q.gte(column, fromIso)
  if (toIso) q = q.lte(column, toIso)
  return q
}

async function safe(fn) {
  try {
    return await fn()
  } catch (err) {
    return { error: err?.message || 'Could not load this section.' }
  }
}

function minutesBetween(a, b) {
  const start = new Date(a).getTime()
  const end = new Date(b).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null
  return (end - start) / 60000
}

// ---- QA review and job orders (period) ----
async function loadQuality(supabase, fromIso, toIso) {
  const [reviewRes, jobRes] = await Promise.all([
    fetchAll(() =>
      between(
        supabase
          .from('qa_reviews')
          .select('assignment_id, decision, reviewed_at')
          .order('reviewed_at', { ascending: false })
          .order('assignment_id', { ascending: true }),
        'reviewed_at',
        fromIso,
        toIso
      )
    ),
    fetchAll(() =>
      between(
        supabase
          .from('job_assignments')
          .select('assignment_id, status, assigned_at, reopen_source')
          .order('assigned_at', { ascending: false })
          .order('assignment_id', { ascending: true }),
        'assigned_at',
        fromIso,
        toIso
      )
    ),
  ])

  const reviews = reviewRes.rows
  const jobs = jobRes.rows
  const approved = reviews.filter((r) => r.decision === 'approved').length
  const rejected = reviews.filter((r) => r.decision === 'rejected').length
  const decided = approved + rejected
  const count = (source) => jobs.filter((j) => j.reopen_source === source).length

  return {
    reviews: decided,
    approved,
    rejected,
    rejectionRate: decided > 0 ? round1((rejected / decided) * 100) : null,
    jobOrders: jobs.length,
    transferred: count('transfer'),
    sentBackAfterQa: count('qa_rejection'),
    reopenedBySupervisor: count('supervisor'),
    reopenedByConsumer: count('consumer'),
    transferRate: jobs.length > 0 ? round1((count('transfer') / jobs.length) * 100) : null,
    truncated: reviewRes.truncated || jobRes.truncated,
  }
}

// ---- Age of tickets that are still open (always right now) ----
const AGE_BUCKETS = [
  { key: 'lt1h', label: 'Under 1 hour', maxHours: 1, bar: 'bg-green-500' },
  { key: 'h1to6', label: '1 to 6 hours', maxHours: 6, bar: 'bg-blue-500' },
  { key: 'h6to24', label: '6 to 24 hours', maxHours: 24, bar: 'bg-amber-400' },
  { key: 'd1to3', label: '1 to 3 days', maxHours: 72, bar: 'bg-orange-500' },
  { key: 'gt3d', label: 'Over 3 days', maxHours: Infinity, bar: 'bg-red-500' },
]

async function loadAging(supabase, coopId) {
  const [reportRes, masterRes] = await Promise.all([
    fetchAll(() =>
      supabase
        .from('reports')
        .select('report_id, created_at')
        .eq('cooperative_id', coopId)
        .is('master_id', null)
        .not('status', 'in', '(resolved,cancelled)')
        .order('created_at', { ascending: true })
        .order('report_id', { ascending: true })
    ),
    fetchAll(() =>
      supabase
        .from('master_tickets')
        .select('master_id, created_at')
        .eq('cooperative_id', coopId)
        .not('status', 'in', '(resolved,cancelled)')
        .order('created_at', { ascending: true })
        .order('master_id', { ascending: true })
    ),
  ])

  const now = Date.now()
  const ages = [...reportRes.rows, ...masterRes.rows]
    .map((r) => (now - new Date(r.created_at).getTime()) / 3600000)
    .filter((h) => h >= 0)

  const buckets = AGE_BUCKETS.map((b) => ({ ...b, count: 0 }))
  ages.forEach((hours) => {
    const bucket = buckets.find((b) => hours < b.maxHours)
    if (bucket) bucket.count += 1
  })

  return {
    total: ages.length,
    buckets: buckets.map(({ key, label, bar, count }) => ({ key, label, bar, count })),
    oldestHours: ages.length > 0 ? Math.max(...ages) : null,
    averageHours: average(ages),
  }
}

// ---- Advisories dated inside the period ----
async function loadAdvisories(supabase, coopId, from, to) {
  const res = await fetchAll(() => {
    let q = supabase
      .from('advisories')
      .select('advisory_id, category, date, start_time, end_time')
      .eq('cooperative_id', coopId)
      .is('archived_at', null)
      .order('date', { ascending: false })
      .order('advisory_id', { ascending: true })
    if (from) q = q.gte('date', from)
    if (to) q = q.lte('date', to)
    return q
  })

  const rows = res.rows
  const status = { upcoming: 0, active: 0, completed: 0 }
  const byCategory = {}
  const lengths = []

  rows.forEach((a) => {
    status[computeStatus(a)] += 1
    const cat = categoryOf(a.category)
    byCategory[cat.label] = (byCategory[cat.label] || 0) + 1
    if (cat.timed && a.end_time) {
      const m = minutesBetween(`${a.date}T${a.start_time}`, `${a.date}T${a.end_time}`)
      if (m != null && m > 0) lengths.push(m)
    }
  })

  return {
    total: rows.length,
    ...status,
    byCategory: ADVISORY_CATEGORIES.map((c) => [c.label, byCategory[c.label] || 0]).filter(
      ([, n]) => n > 0
    ),
    interruptions: lengths.length,
    averageLengthMinutes: average(lengths),
    longestMinutes: lengths.length > 0 ? Math.max(...lengths) : null,
    truncated: res.truncated,
  }
}

// ---- FAQ inquiries (period) and FAQ entries (current) ----
async function loadFaq(supabase, coopId, fromIso, toIso) {
  const [inquiryRes, entryRes] = await Promise.all([
    fetchAll(() =>
      between(
        supabase
          .from('faq_inquiries')
          .select('faq_inquiries_id, consumer_id, status, submitted_at, answered_at')
          .order('submitted_at', { ascending: false })
          .order('faq_inquiries_id', { ascending: true }),
        'submitted_at',
        fromIso,
        toIso
      )
    ),
    fetchAll(() =>
      supabase
        .from('faq_entries')
        .select('faq_id, archived_at, question_tl, answer_tl')
        .eq('cooperative_id', coopId)
        .order('faq_id', { ascending: true })
    ),
  ])

  // Inquiries carry no cooperative, so keep only this cooperative's consumers
  const consumerIds = Array.from(new Set(inquiryRes.rows.map((i) => i.consumer_id).filter(Boolean)))
  const mine = new Set()
  const userChunks = await Promise.all(
    chunk(consumerIds, 100).map((ids) =>
      supabase.from('users').select('id, cooperative_id').in('id', ids)
    )
  )
  userChunks.forEach((res) => {
    ;(res.data || []).forEach((u) => {
      if (u.cooperative_id === coopId) mine.add(u.id)
    })
  })

  const inquiries = inquiryRes.rows.filter((i) => mine.has(i.consumer_id))
  const answered = inquiries.filter((i) => i.status === 'answered')
  const pending = inquiries.filter((i) => i.status === 'pending')
  const answerTimes = answered
    .map((i) => (i.answered_at ? minutesBetween(i.submitted_at, i.answered_at) : null))
    .filter((m) => m != null)

  const active = entryRes.rows.filter((e) => !e.archived_at)

  return {
    received: inquiries.length,
    answered: answered.length,
    pending: pending.length,
    answeredRate: inquiries.length > 0 ? round1((answered.length / inquiries.length) * 100) : null,
    averageAnswerMinutes: average(answerTimes),
    entriesActive: active.length,
    entriesArchived: entryRes.rows.length - active.length,
    entriesWithTagalog: active.filter((e) => e.question_tl || e.answer_tl).length,
    truncated: inquiryRes.truncated || entryRes.truncated,
  }
}

// ---- Consumers ----
async function loadConsumers(supabase, coopId, fromIso, toIso) {
  const base = () =>
    supabase
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('cooperative_id', coopId)
      .eq('user_type', 'consumer')

  const [totalRes, newRes, linkRes] = await Promise.all([
    base(),
    between(base(), 'created_at', fromIso, toIso),
    fetchAll(() =>
      supabase
        .from('consumer_bill_links')
        .select('consumer_id, account_number')
        .eq('cooperative_id', coopId)
        .eq('status', 'approved')
        .order('consumer_id', { ascending: true })
        .order('account_number', { ascending: true })
    ),
  ])

  if (totalRes.error) throw new Error(totalRes.error.message)
  const total = totalRes.count ?? 0
  const withAccount = new Set(linkRes.rows.map((l) => l.consumer_id)).size

  return {
    total,
    newInPeriod: newRes.count ?? 0,
    withAccount,
    accounts: linkRes.rows.length,
    withAccountRate: total > 0 ? round1((withAccount / total) * 100) : null,
  }
}

// from / to = 'YYYY-MM-DD' or null (all time)
export async function loadOperationsData(supabase, { from, to }) {
  const coopId = await getMyCooperativeId(supabase)
  if (!coopId) throw new Error('Unable to load your cooperative.')
  const { fromIso, toIso } = bounds(from, to)

  const [quality, aging, advisories, faq, consumers] = await Promise.all([
    safe(() => loadQuality(supabase, fromIso, toIso)),
    safe(() => loadAging(supabase, coopId)),
    safe(() => loadAdvisories(supabase, coopId, from, to)),
    safe(() => loadFaq(supabase, coopId, fromIso, toIso)),
    safe(() => loadConsumers(supabase, coopId, fromIso, toIso)),
  ])

  return { quality, aging, advisories, faq, consumers }
}

// ---------------------------------------------------------------------------
// Pure helpers. They use data the Reports page already loaded, so they follow
// the period AND the filters.
// ---------------------------------------------------------------------------

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MANILA = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  weekday: 'short',
  hour: 'numeric',
  hourCycle: 'h23',
})

export function hourLabel(hour) {
  const period = hour >= 12 ? 'PM' : 'AM'
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h} ${period}`
}

// tickets = data.tickets of the Reports page ({ date, ... } per report)
export function buildPeakTimes(tickets) {
  const hours = Array(24).fill(0)
  const days = Object.fromEntries(DAY_ORDER.map((d) => [d, 0]))

  for (const t of tickets || []) {
    const parts = MANILA.formatToParts(new Date(t.date))
    const hour = Number(parts.find((p) => p.type === 'hour')?.value)
    const day = parts.find((p) => p.type === 'weekday')?.value
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) hours[hour] += 1
    if (day in days) days[day] += 1
  }

  const hourRows = hours.map((count, hour) => ({ hour, label: hourLabel(hour), count }))
  const dayRows = DAY_ORDER.map((day) => ({ day, count: days[day] }))
  const total = hours.reduce((n, c) => n + c, 0)
  const peakHour = total > 0 ? hourRows.reduce((b, h) => (h.count > b.count ? h : b), hourRows[0]) : null
  const peakDay = total > 0 ? dayRows.reduce((b, d) => (d.count > b.count ? d : b), dayRows[0]) : null

  return { total, hours: hourRows, days: dayRows, peakHour, peakDay }
}

// linemen = data.linemen of the Reports page (each has ratingCount, distribution)
export function buildSatisfaction(linemen) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let sum = 0
  let count = 0
  let rated = 0

  for (const l of linemen || []) {
    if (l.ratingCount > 0) rated += 1
    for (let star = 1; star <= 5; star++) {
      const n = l.distribution?.[star] || 0
      distribution[star] += n
      sum += star * n
      count += n
    }
  }

  return { count, rated, average: count > 0 ? sum / count : null, distribution }
}