// Plain-sentence key findings for the Power Rates, Operations and Billing tabs.
// Rule-based, no AI. Each function returns an array of sentences (empty when
// there is nothing to say), so the page and the exports can share them.

import { RATE_CLASSES, peso } from '@/lib/billing/powerRates'
import { formatMinutes } from '@/lib/performance'
import { formatDuration } from '@/lib/stageTimes'
import { buildPeakTimes, buildSatisfaction } from '@/lib/reports/loadOperations'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// rates = the object returned by loadRatesData()
export function buildRatesFindings(rates) {
  if (!rates?.hasData || !rates.comparison?.rows?.length) return []
  const out = []
  const { rows, highest, lowest, spread } = rates.comparison

  rows.forEach((r) => {
    let line = `${r.label} rate for ${rates.selectedLabel} is ${peso(r.rate)}/kWh`
    if (r.change === 0) {
      line += ', unchanged from the previous month'
    } else if (r.change != null) {
      const pct = r.pct != null ? ` (${Math.abs(r.pct)}%)` : ''
      line += `, ${r.change > 0 ? 'up' : 'down'} ${peso(Math.abs(r.change))}${pct} from the previous month`
    }
    out.push(`${line}.`)
  })

  if (rows.length > 1) {
    out.push(
      `Highest rate: ${highest.label} (${peso(highest.rate)}). Lowest: ${lowest.label} (${peso(lowest.rate)}). Spread: ${peso(spread)}.`
    )
  }

  const first = RATE_CLASSES.find((c) => rates.components?.[c.key]?.length)
  if (first) {
    const top = [...rates.components[first.key]].sort((a, b) => b.amount - a.amount)[0]
    const share = top.share != null ? ` (${top.share}% of the total)` : ''
    out.push(`Largest charge in the ${first.label} rate: ${top.label}${share}.`)
  }

  return out
}

// ops  = the object returned by loadOperationsData()
// data = the Reports page data (tickets and linemen follow the filters)
export function buildOperationsFindings(ops, data) {
  if (!ops) return []
  const out = []

  const q = ops.quality
  if (q && !q.error) {
    if (q.rejectionRate != null) {
      out.push(`${q.rejectionRate}% of QA reviews were rejected (${q.rejected} of ${q.reviews}).`)
    }
    if (q.transferred > 0) {
      out.push(`${plural(q.transferred, 'job order was', 'job orders were')} transferred to another lineman.`)
    }
  }

  const a = ops.aging
  if (a && !a.error) {
    if (a.total > 0) {
      const old = a.buckets.find((b) => b.key === 'gt3d')?.count || 0
      let line = `${plural(a.total, 'ticket is', 'tickets are')} still open, the oldest for ${formatDuration(a.oldestHours * 60)}`
      if (old > 0) line += `. ${plural(old, 'has', 'have')} been open for more than 3 days`
      out.push(`${line}.`)
    } else {
      out.push('No tickets are waiting. Every ticket is resolved or declined.')
    }
  }

  const peak = buildPeakTimes(data?.tickets)
  if (peak.total > 0) {
    out.push(`Most reports are filed on ${peak.peakDay.day}, busiest around ${peak.peakHour.label} (Philippine time).`)
  }

  const sat = buildSatisfaction(data?.linemen)
  if (sat.count > 0) {
    out.push(`Consumers rated resolved jobs ${sat.average.toFixed(1)} out of 5 on average (${plural(sat.count, 'rating', 'ratings')}).`)
  }

  const adv = ops.advisories
  if (adv && !adv.error && adv.total > 0) {
    let line = `${plural(adv.total, 'advisory was', 'advisories were')} published in this period`
    if (adv.active > 0) line += `, ${adv.active} still active`
    if (adv.averageLengthMinutes != null) {
      line += `. Power interruptions with an end time averaged ${formatMinutes(adv.averageLengthMinutes)}`
    }
    out.push(`${line}.`)
  }

  const faq = ops.faq
  if (faq && !faq.error) {
    if (faq.pending > 0) {
      out.push(`${plural(faq.pending, 'consumer question is', 'consumer questions are')} waiting for an answer.`)
    } else if (faq.received > 0) {
      out.push(`All ${plural(faq.received, 'consumer question', 'consumer questions')} in this period were answered.`)
    }
  }

  const c = ops.consumers
  if (c && !c.error && c.newInPeriod > 0) {
    out.push(`${plural(c.newInPeriod, 'new consumer account was', 'new consumer accounts were')} registered in this period.`)
  }

  return out
}

// result = the object returned by the billing check (mode 'linked')
export function buildBillingFindings(result) {
  if (!result?.totals) return []
  const t = result.totals
  const out = []

  const problems = t.notFound + t.nameDiffers + t.locationDiffers + t.duplicates
  if (problems === 0) {
    out.push(`No account discrepancies were found in the ${plural(t.checked, 'linked account', 'linked accounts')} checked.`)
  } else {
    const parts = []
    if (t.notFound) parts.push(`${t.notFound} not found in billing`)
    if (t.nameDiffers) parts.push(`${t.nameDiffers} with a different name`)
    if (t.locationDiffers) parts.push(`${t.locationDiffers} with a different location`)
    if (t.duplicates) parts.push(`${t.duplicates} linked more than once`)
    out.push(`Of ${plural(t.checked, 'linked account', 'linked accounts')} checked: ${parts.join(', ')}.`)
  }

  const off = t.ratesAbove + t.ratesBelow
  if (off === 0) {
    if (t.ratesWithin > 0) out.push(`All ${t.ratesWithin} compared billed rates are within ${result.tolerance}% of the published rate.`)
  } else {
    out.push(
      `${plural(off, 'account has', 'accounts have')} a billed rate more than ${result.tolerance}% away from the published rate (${t.ratesAbove} above, ${t.ratesBelow} below).`
    )
  }

  if (result.partial) out.push('The check stopped early because the billing system was slow, so some accounts were not checked.')
  if (result.limited) out.push(`Only the first ${result.maxAccounts} of ${t.linked} linked accounts were checked.`)

  return out
}