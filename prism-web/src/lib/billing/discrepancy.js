// Pure comparison helpers for the billing discrepancy check.
// No database or network calls here, so the server route and the page can share them.

// A billed rate this far from the published rate is flagged
export const TOLERANCE_PCT = 10
export const BILLS_PER_ACCOUNT = 3 // latest bills compared per linked account
export const TEST_BILLS = 6 // latest bills shown when testing one account

function tokens(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

export function sameText(a, b) {
  return tokens(a).join(' ') === tokens(b).join(' ')
}

// True when every word of the shorter name is found in the longer one,
// so "Juan Dela Cruz" matches "Juan dela Cruz" and "JUAN D CRUZ" does not.
export function namesMatch(firstA, lastA, firstB, lastB) {
  const a = tokens(`${firstA} ${lastA}`)
  const b = tokens(`${firstB} ${lastB}`)
  if (a.length === 0 || b.length === 0) return true // nothing to compare
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  return short.every((t) => long.includes(t))
}

// Billing account type -> the power rate class it is compared with.
// "commercial" can be Low or High Voltage, so Low Voltage is assumed.
export function classForAccountType(type) {
  const t = String(type ?? '').trim().toLowerCase()
  if (t === 'residential') return { key: 'residential', assumed: false }
  if (t === 'commercial') return { key: 'low_voltage', assumed: true }
  return { key: null, assumed: false }
}

// rows  = bills from the billing API ({ bill_period, kwh_used, amount_due })
// rates = { 'YYYY-MM': { residential: 11.2, low_voltage: 10.9, ... } }
// Returns the latest `take` bills with kWh used, each with its billed rate.
export function compareBills(rows, rates, classKey, take) {
  return (rows || [])
    .map((r) => ({
      ym: String(r.bill_period ?? ''),
      kwh: Number(r.kwh_used),
      amount: Number(r.amount_due),
    }))
    .filter((r) => /^\d{4}-\d{2}$/.test(r.ym) && Number.isFinite(r.kwh) && r.kwh > 0 && Number.isFinite(r.amount))
    .sort((a, b) => b.ym.localeCompare(a.ym))
    .slice(0, take)
    .map((r) => {
      const billed = Math.round((r.amount / r.kwh) * 10000) / 10000
      const published = classKey ? rates?.[r.ym]?.[classKey] ?? null : null
      if (published == null) {
        return { ...r, billed, published: null, diffPct: null, status: 'no_rate' }
      }
      const diffPct = Math.round(((billed - published) / published) * 1000) / 10
      const status = Math.abs(diffPct) <= TOLERANCE_PCT ? 'within' : diffPct > 0 ? 'above' : 'below'
      return { ...r, billed, published, diffPct, status }
    })
}

// One status for an account: the bill furthest from the published rate
export function summarizeRate(items) {
  if (items.length === 0) return { status: 'no_usage', worst: null }
  const compared = items.filter((i) => i.published != null)
  if (compared.length === 0) return { status: 'no_rate', worst: null }
  const worst = compared.reduce(
    (best, i) => (Math.abs(i.diffPct) > Math.abs(best.diffPct) ? i : best),
    compared[0]
  )
  return { status: worst.status, worst }
}