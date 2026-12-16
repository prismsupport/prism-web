import { RATE_CLASSES, monthLabel } from '@/lib/billing/powerRates'

const round1 = (v) => Math.round(v * 10) / 10
const round2 = (v) => Math.round(v * 100) / 100
const round4 = (v) => Math.round(v * 10000) / 10000

function pctChange(change, previous) {
  return previous ? round1((change / previous) * 100) : null
}

function sameLabel(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
}

export async function loadRatesData(supabase, { months = 12, month = null } = {}) {
  const { data, error } = await supabase
    .from('power_rates')
    .select('rate_id, billing_month, consumer_class, total_rate, components, advisory_id')
    .order('billing_month', { ascending: false })
    .limit(600)

  if (error) throw new Error(error.message)

  const byMonth = new Map()
  ;(data || []).forEach((r) => {
    const ym = String(r.billing_month).slice(0, 7)
    if (!byMonth.has(ym)) {
      byMonth.set(ym, { ym, label: monthLabel(ym), advisoryPosted: false, classes: {} })
    }
    const entry = byMonth.get(ym)
    entry.classes[r.consumer_class] = {
      rate: Number(r.total_rate),
      components: Array.isArray(r.components) ? r.components : [],
      change: null,
      pct: null,
      previousComponents: [],
    }
    if (r.advisory_id) entry.advisoryPosted = true
  })

  let list = Array.from(byMonth.values()).sort((a, b) => a.ym.localeCompare(b.ym))

  const previousByClass = {}
  list.forEach((m) => {
    RATE_CLASSES.forEach((c) => {
      const current = m.classes[c.key]
      if (!current) return
      const previous = previousByClass[c.key]
      if (previous) {
        current.change = round4(current.rate - previous.rate)
        current.pct = pctChange(current.change, previous.rate)
        current.previousComponents = previous.components
      }
      previousByClass[c.key] = current
    })
  })

  if (months) list = list.slice(-months)

  const monthOptions = list.map((m) => m.ym).reverse()
  const selectedMonth =
    month && list.some((m) => m.ym === month) ? month : list[list.length - 1]?.ym ?? null
  const selected = list.find((m) => m.ym === selectedMonth) || null

  const byClass = {}
  RATE_CLASSES.forEach((c) => {
    const series = list
      .filter((m) => m.classes[c.key])
      .map((m) => ({
        ym: m.ym,
        label: m.label,
        rate: m.classes[c.key].rate,
        change: m.classes[c.key].change,
        pct: m.classes[c.key].pct,
      }))

    if (series.length === 0) {
      byClass[c.key] = { label: c.label, hasData: false, series: [] }
      return
    }

    const latest = series[series.length - 1]
    const previous = series.length > 1 ? series[series.length - 2] : null
    const change = previous ? round4(latest.rate - previous.rate) : null
    const rates = series.map((s) => s.rate)
    const highest = series.reduce((best, s) => (s.rate > best.rate ? s : best), series[0])
    const lowest = series.reduce((best, s) => (s.rate < best.rate ? s : best), series[0])

    byClass[c.key] = {
      label: c.label,
      hasData: true,
      latest,
      previous,
      change,
      pct: previous ? pctChange(change, previous.rate) : null,
      average: round4(rates.reduce((n, v) => n + v, 0) / rates.length),
      highest,
      lowest,
      series,
    }
  })

  const residentialRate = selected?.classes.residential?.rate ?? null
  const rows = selected
    ? RATE_CLASSES.filter((c) => selected.classes[c.key]).map((c) => {
        const entry = selected.classes[c.key]
        const isResidential = c.key === 'residential'
        return {
          key: c.key,
          label: c.label,
          hint: c.hint,
          rate: entry.rate,
          change: entry.change,
          pct: entry.pct,
          vsResidential:
            residentialRate != null && !isResidential ? round4(entry.rate - residentialRate) : null,
          ratioToResidential:
            residentialRate && !isResidential ? round2(entry.rate / residentialRate) : null,
        }
      })
    : []

  const highestRow = rows.length > 0 ? rows.reduce((b, r) => (r.rate > b.rate ? r : b), rows[0]) : null
  const lowestRow = rows.length > 0 ? rows.reduce((b, r) => (r.rate < b.rate ? r : b), rows[0]) : null

  const comparison = {
    rows,
    highest: highestRow,
    lowest: lowestRow,
    spread: highestRow && lowestRow ? round4(highestRow.rate - lowestRow.rate) : null,
  }

  const components = {}
  if (selected) {
    RATE_CLASSES.forEach((c) => {
      const entry = selected.classes[c.key]
      if (!entry || entry.components.length === 0) return
      components[c.key] = entry.components.map((x) => {
        const amount = Number(x.amount)
        const before = entry.previousComponents.find((p) => sameLabel(p.label, x.label))
        const previous = before ? Number(before.amount) : null
        return {
          label: x.label,
          amount,
          share: entry.rate ? round1((amount / entry.rate) * 100) : null,
          previous,
          change: previous != null ? round4(amount - previous) : null,
        }
      })
    })
  }

  return {
    hasData: list.length > 0,
    months: list,
    monthOptions,
    selectedMonth,
    selectedLabel: selected?.label ?? '',
    byClass,
    comparison,
    components,
  }
}