// Extra PDF sections: Power Rates, Operational Summaries and Billing.
// Uses the drawing helpers from exportPdf.js and only characters the built-in
// PDF font supports (so "PHP" instead of the peso sign, no arrows or stars).

import { RATE_CLASSES } from '@/lib/billing/powerRates'
import { formatMinutes } from '@/lib/performance'
import { formatDuration } from '@/lib/stageTimes'

const php = (v) => `PHP ${Number(v).toFixed(4)}`
const pct = (v) => (v == null ? '-' : `${v}%`)
const dur = (v) => (v == null ? '-' : formatDuration(v))
const mins = (v) => (v == null ? '-' : formatMinutes(v))
const val = (v) => (v == null ? '-' : v)
const signed = (v) => (v == null ? '-' : v === 0 ? '0.0000' : `${v > 0 ? '+' : '-'}${Math.abs(v).toFixed(4)}`)
const RIGHT = { halign: 'right', fontStyle: 'bold' }
const RIGHT_PLAIN = { halign: 'right' }

const classLabel = (key) => RATE_CLASSES.find((c) => c.key === key)?.label || '-'

const ISSUE_TEXT = {
  not_found: 'Not found in billing',
  name_differs: 'Name differs',
  location_differs: 'Location differs',
  duplicate: 'Linked more than once',
  lookup_failed: 'Could not check',
}

function changeText(change, pctValue) {
  if (change == null) return '-'
  const extra = pctValue != null ? ` (${pctValue > 0 ? '+' : ''}${pctValue}%)` : ''
  return `${signed(change)}${extra}`
}

function drawRates(h, rates) {
  h.heading(
    'Power Rates',
    'Rate per kWh by consumer class. Rates are monthly, so this section does not follow the period and filters.'
  )
  if (!rates?.hasData) return h.emptyNote('No power rates saved yet.')

  h.subheading(`Comparison across consumer classes: ${rates.selectedLabel}`)
  h.table(
    ['Consumer class', 'Rate per kWh', 'Change vs last month', 'Difference from Residential', 'Ratio'],
    rates.comparison.rows.map((r) => [
      r.label,
      php(r.rate),
      changeText(r.change, r.pct),
      r.vsResidential == null ? '-' : signed(r.vsResidential),
      r.ratioToResidential == null ? '-' : `${r.ratioToResidential.toFixed(2)}x`,
    ]),
    { 1: RIGHT, 2: RIGHT_PLAIN, 3: RIGHT_PLAIN, 4: RIGHT_PLAIN }
  )

  h.subheading('Monthly summary (latest 12 months, newest first)')
  const latest = [...rates.months].reverse().slice(0, 12)
  h.table(
    ['Month', ...RATE_CLASSES.map((c) => c.label)],
    latest.map((m) => [
      m.label,
      ...RATE_CLASSES.map((c) => {
        const e = m.classes[c.key]
        if (!e) return '-'
        const change = e.change == null || e.change === 0 ? '' : ` (${signed(e.change)})`
        return `${php(e.rate)}${change}`
      }),
    ]),
    { 1: RIGHT_PLAIN, 2: RIGHT_PLAIN, 3: RIGHT_PLAIN }
  )

  RATE_CLASSES.forEach((c) => {
    const list = rates.components?.[c.key]
    if (!list || list.length === 0) return
    h.subheading(`${c.label} charge breakdown: ${rates.selectedLabel}`)
    h.table(
      ['Charge', 'Amount per kWh', 'Share of total', 'Change vs last month'],
      list.map((x) => [x.label, php(x.amount), pct(x.share), x.change == null ? '-' : signed(x.change)]),
      { 1: RIGHT, 2: RIGHT_PLAIN, 3: RIGHT_PLAIN }
    )
  })
}

function drawOperations(h, extras) {
  const ops = extras.operations
  h.heading(
    'Operational Summaries',
    'QA review, job orders, advisories, FAQ and consumers follow the period. Peak times and satisfaction follow the period and filters. Open ticket aging is the situation at export time.'
  )
  if (!ops) return h.emptyNote('Operational summaries could not be loaded for this export.')

  const rows = []
  const add = (measure, value) => rows.push([measure, value])

  const q = ops.quality
  if (q && !q.error) {
    add('QA reviews (approved / rejected)', `${q.reviews} (${q.approved} / ${q.rejected})`)
    add('QA rejection rate', pct(q.rejectionRate))
    add('Job orders', q.jobOrders)
    add('Transferred to another lineman', q.transferred)
    add('Sent back after QA', q.sentBackAfterQa)
    add('Reopened by supervisor', q.reopenedBySupervisor)
    add('Reopened at consumer request', q.reopenedByConsumer)
  }

  const sat = extras.satisfaction
  if (sat?.count > 0) {
    add('Average consumer rating (out of 5)', `${sat.average.toFixed(1)} from ${sat.count} ratings`)
  }

  const adv = ops.advisories
  if (adv && !adv.error) {
    add('Advisories in period (upcoming / active / completed)', `${adv.total} (${adv.upcoming} / ${adv.active} / ${adv.completed})`)
    if (adv.interruptions > 0) {
      add('Average power interruption length', mins(adv.averageLengthMinutes))
      add('Longest power interruption', mins(adv.longestMinutes))
    }
  }

  const faq = ops.faq
  if (faq && !faq.error) {
    add('Consumer questions (answered / pending)', `${faq.received} (${faq.answered} / ${faq.pending})`)
    add('Average time to answer', dur(faq.averageAnswerMinutes))
    add('Active FAQ entries (with Tagalog)', `${faq.entriesActive} (${faq.entriesWithTagalog})`)
  }

  const c = ops.consumers
  if (c && !c.error) {
    add('Registered consumers', c.total)
    add('New consumers in period', c.newInPeriod)
    add('Consumers with a linked billing account', `${c.withAccount} (${pct(c.withAccountRate)})`)
  }

  if (rows.length > 0) h.table(['Measure', 'Value'], rows, { 1: RIGHT })

  const a = ops.aging
  if (a && !a.error) {
    h.subheading(`Open ticket aging (${a.total} open, oldest ${dur(a.oldestHours == null ? null : a.oldestHours * 60)})`)
    if (a.total === 0) h.emptyNote('No open tickets.')
    else h.barList(a.buckets.map((b) => [b.label, b.count]), 5)
  }

  const peak = extras.peak
  if (peak?.total > 0) {
    h.subheading(`Reports by day of week (busiest: ${peak.peakDay.day}, around ${peak.peakHour.label}, Philippine time)`)
    h.barList(peak.days.map((d) => [d.day, d.count]), 7)
  }

  if (sat?.count > 0) {
    h.subheading('Consumer ratings')
    h.barList([5, 4, 3, 2, 1].map((s) => [`${s} star`, sat.distribution[s]]), 5)
  }

  if (adv && !adv.error && adv.byCategory.length > 0) {
    h.subheading('Advisories by category')
    h.barList(adv.byCategory, 6)
  }
}

function drawBilling(h, extras) {
  if (extras.billingStatus === 'hidden') return

  h.heading(
    'Billing Discrepancy Check',
    'Linked consumer accounts compared with the billing system, and billed rates compared with the published rates. A flag means worth a look, not proof of an error. Nothing from the billing system is stored.'
  )

  const b = extras.billing
  if (!b?.totals) {
    return h.emptyNote('The billing check was not run before this export, so it is not included.')
  }

  const t = b.totals
  h.table(
    ['Measure', 'Count'],
    [
      ['Linked accounts / checked', `${t.linked} / ${t.checked}`],
      ['Not found in billing', t.notFound],
      ['Name differs', t.nameDiffers],
      ['Location differs', t.locationDiffers],
      ['Linked more than once', t.duplicates],
      [`Billed rate within ${b.tolerance}% of published`, t.ratesWithin],
      ['Billed above published', t.ratesAbove],
      ['Billed below published', t.ratesBelow],
      ['Not compared (no published rate, no usage, or not reachable)', t.ratesNoPublished + t.ratesNoUsage + t.lookupFailed],
    ],
    { 1: RIGHT }
  )

  const flagged = b.flagged || []
  if (flagged.length === 0) return h.emptyNote('No discrepancies in the accounts checked.')

  const LIMIT = 40
  const body = flagged.slice(0, LIMIT).map((r) => {
    const issues = r.issues.map((i) => ISSUE_TEXT[i.type] || i.type)
    if (r.rate.status === 'above' || r.rate.status === 'below') {
      const w = r.rate.worst
      issues.push(
        `Billed ${r.rate.status === 'above' ? 'above' : 'below'} published, ${w.ym}: ${php(w.billed)} vs ${php(w.published)} (${w.diffPct > 0 ? '+' : ''}${w.diffPct}%, ${classLabel(r.rate.classKey)}${r.rate.assumedClass ? ', assumed' : ''})`
      )
    }
    return [r.account, r.consumerName || '-', val(r.billing?.name), issues.join('; ')]
  })
  h.subheading('Flagged accounts')
  h.table(['Account', 'Consumer in PRISM', 'Name in billing', 'Issues'], body)
  if (flagged.length > LIMIT) {
    h.emptyNote(`Showing the first ${LIMIT} of ${flagged.length}. The Excel export lists all of them.`)
  }
  if (b.partial || b.limited) {
    h.emptyNote(
      b.partial
        ? 'The check stopped early because the billing system was slow.'
        : `Only the first ${b.maxAccounts} of ${t.linked} linked accounts were checked.`
    )
  }
}

// h = { heading, subheading, table, barList, emptyNote } from exportPdf.js
export function drawExtraSections(h, extras) {
  if (!extras) return
  drawRates(h, extras.rates)
  drawOperations(h, extras)
  drawBilling(h, extras)
}