// Extra sheets for the Excel export: Power Rates, Operations and Billing.
// addTable is passed in from exportExcel.js so both files share one table style.

import { RATE_CLASSES } from '@/lib/billing/powerRates'

const RATE_FMT = '0.0000'
const frac = (pct) => (pct == null ? null : pct / 100)
const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10)

const ISSUE_TEXT = {
  not_found: 'Not found in billing',
  name_differs: 'Name differs',
  location_differs: 'Location differs',
  duplicate: 'Linked more than once',
  lookup_failed: 'Could not check',
}
const RATE_TEXT = { above: 'Billed above published', below: 'Billed below published' }

const classLabel = (key) => RATE_CLASSES.find((c) => c.key === key)?.label || '-'

function addRateSheets(workbook, rates, meta, addTable) {
  if (!rates?.hasData) return

  // Monthly summary, newest first
  const summaryColumns = [{ header: 'Month', key: 'month', width: 20 }]
  RATE_CLASSES.forEach((c) => {
    summaryColumns.push({ header: `${c.label} (PHP/kWh)`, key: `${c.key}_rate`, width: 24, numFmt: RATE_FMT })
    summaryColumns.push({ header: `${c.label} change`, key: `${c.key}_change`, width: 22, numFmt: RATE_FMT })
  })
  summaryColumns.push({ header: 'Advisory posted', key: 'advisory', width: 16 })

  const summaryRows = [...rates.months].reverse().map((m) => {
    const row = { month: m.label, advisory: m.advisoryPosted ? 'Yes' : 'No' }
    RATE_CLASSES.forEach((c) => {
      const entry = m.classes[c.key]
      row[`${c.key}_rate`] = entry ? entry.rate : null
      row[`${c.key}_change`] = entry ? entry.change : null
    })
    return row
  })
  addTable(workbook, meta, 'Power Rates', summaryColumns, summaryRows)

  // Class comparison for the selected month
  addTable(
    workbook,
    meta,
    'Rate Comparison',
    [
      { header: 'Month', key: 'month', width: 20 },
      { header: 'Consumer class', key: 'label', width: 20 },
      { header: 'Rate (PHP/kWh)', key: 'rate', width: 18, numFmt: RATE_FMT },
      { header: 'Change vs last month', key: 'change', width: 22, numFmt: RATE_FMT },
      { header: 'Change %', key: 'pct', width: 12, numFmt: '0.0%' },
      { header: 'Difference from Residential', key: 'diff', width: 26, numFmt: RATE_FMT },
      { header: 'Ratio to Residential', key: 'ratio', width: 20, numFmt: '0.00' },
    ],
    rates.comparison.rows.map((r) => ({
      month: rates.selectedLabel,
      label: r.label,
      rate: r.rate,
      change: r.change,
      pct: frac(r.pct),
      diff: r.vsResidential,
      ratio: r.ratioToResidential,
    }))
  )

  // Charge breakdown for the selected month
  const chargeRows = []
  RATE_CLASSES.forEach((c) => {
    ;(rates.components?.[c.key] || []).forEach((x) => {
      chargeRows.push({
        month: rates.selectedLabel,
        label: c.label,
        charge: x.label,
        amount: x.amount,
        share: frac(x.share),
        change: x.change,
      })
    })
  })
  if (chargeRows.length > 0) {
    addTable(
      workbook,
      meta,
      'Rate Charges',
      [
        { header: 'Month', key: 'month', width: 20 },
        { header: 'Consumer class', key: 'label', width: 20 },
        { header: 'Charge', key: 'charge', width: 32 },
        { header: 'Amount (PHP/kWh)', key: 'amount', width: 20, numFmt: RATE_FMT },
        { header: 'Share of total', key: 'share', width: 16, numFmt: '0.0%' },
        { header: 'Change vs last month', key: 'change', width: 22, numFmt: RATE_FMT },
      ],
      chargeRows
    )
  }
}

function addOperationsSheet(workbook, extras, meta, addTable) {
  const ops = extras.operations
  if (!ops) return

  const rows = []
  const add = (section, measure, value, note = '') => rows.push({ section, measure, value, note })
  const PERIOD = 'Follows the period'

  const q = ops.quality
  if (q?.error) add('QA review and job orders', 'Not available', q.error)
  else if (q) {
    add('QA review and job orders', 'QA reviews', q.reviews, PERIOD)
    add('QA review and job orders', 'Approved', q.approved, PERIOD)
    add('QA review and job orders', 'Rejected', q.rejected, PERIOD)
    add('QA review and job orders', 'Rejection rate (%)', q.rejectionRate, PERIOD)
    add('QA review and job orders', 'Job orders', q.jobOrders, PERIOD)
    add('QA review and job orders', 'Transferred to another lineman', q.transferred, PERIOD)
    add('QA review and job orders', 'Sent back after QA', q.sentBackAfterQa, PERIOD)
    add('QA review and job orders', 'Reopened by supervisor', q.reopenedBySupervisor, PERIOD)
    add('QA review and job orders', 'Reopened at consumer request', q.reopenedByConsumer, PERIOD)
  }

  const a = ops.aging
  if (a?.error) add('Open ticket aging', 'Not available', a.error)
  else if (a) {
    const NOW = 'Current, not period'
    add('Open ticket aging', 'Open tickets', a.total, NOW)
    a.buckets.forEach((b) => add('Open ticket aging', b.label, b.count, NOW))
    add('Open ticket aging', 'Average age (hours)', round1(a.averageHours), NOW)
    add('Open ticket aging', 'Oldest ticket (hours)', round1(a.oldestHours), NOW)
  }

  const FILTERS = 'Follows the period and filters'
  const peak = extras.peak
  if (peak?.total > 0) {
    add('Peak reporting times', 'Busiest hour (Philippine time)', `${peak.peakHour.label} (${peak.peakHour.count} reports)`, FILTERS)
    add('Peak reporting times', 'Busiest day', `${peak.peakDay.day} (${peak.peakDay.count} reports)`, FILTERS)
    peak.days.forEach((d) => add('Peak reporting times', `Reports on ${d.day}`, d.count, FILTERS))
  }

  const sat = extras.satisfaction
  if (sat?.count > 0) {
    add('Consumer satisfaction', 'Average rating (out of 5)', Math.round(sat.average * 100) / 100, FILTERS)
    add('Consumer satisfaction', 'Ratings', sat.count, FILTERS)
    ;[5, 4, 3, 2, 1].forEach((s) => add('Consumer satisfaction', `${s}-star ratings`, sat.distribution[s], FILTERS))
  }

  const adv = ops.advisories
  if (adv?.error) add('Advisories', 'Not available', adv.error)
  else if (adv) {
    add('Advisories', 'Advisories in period', adv.total, PERIOD)
    add('Advisories', 'Upcoming', adv.upcoming, PERIOD)
    add('Advisories', 'Active', adv.active, PERIOD)
    add('Advisories', 'Completed', adv.completed, PERIOD)
    adv.byCategory.forEach(([label, n]) => add('Advisories', label, n, PERIOD))
    add('Advisories', 'Interruptions with an end time', adv.interruptions, PERIOD)
    add('Advisories', 'Average interruption length (min)', round1(adv.averageLengthMinutes), PERIOD)
    add('Advisories', 'Longest interruption (min)', round1(adv.longestMinutes), PERIOD)
  }

  const faq = ops.faq
  if (faq?.error) add('FAQ', 'Not available', faq.error)
  else if (faq) {
    add('FAQ', 'Questions received', faq.received, PERIOD)
    add('FAQ', 'Answered', faq.answered, PERIOD)
    add('FAQ', 'Pending', faq.pending, PERIOD)
    add('FAQ', 'Answered rate (%)', faq.answeredRate, PERIOD)
    add('FAQ', 'Average time to answer (min)', round1(faq.averageAnswerMinutes), PERIOD)
    add('FAQ', 'Active FAQ entries', faq.entriesActive, 'Current')
    add('FAQ', 'Entries with a Tagalog version', faq.entriesWithTagalog, 'Current')
    add('FAQ', 'Archived entries', faq.entriesArchived, 'Current')
  }

  const c = ops.consumers
  if (c?.error) add('Consumers', 'Not available', c.error)
  else if (c) {
    add('Consumers', 'Registered consumers', c.total, 'Current')
    add('Consumers', 'New in period', c.newInPeriod, PERIOD)
    add('Consumers', 'With a linked billing account', c.withAccount, 'Current')
    add('Consumers', 'Linked account rate (%)', c.withAccountRate, 'Current')
    add('Consumers', 'Approved billing accounts', c.accounts, 'Current')
  }

  addTable(
    workbook,
    meta,
    'Operations',
    [
      { header: 'Section', key: 'section', width: 28 },
      { header: 'Measure', key: 'measure', width: 44 },
      { header: 'Value', key: 'value', width: 24 },
      { header: 'Covers', key: 'note', width: 30 },
    ],
    rows
  )
}

function addBillingSheets(workbook, billing, meta, addTable) {
  if (!billing?.totals) return
  const t = billing.totals

  addTable(
    workbook,
    meta,
    'Billing Check',
    [
      { header: 'Measure', key: 'measure', width: 44 },
      { header: 'Count', key: 'count', width: 14 },
    ],
    [
      { measure: 'Linked accounts', count: t.linked },
      { measure: 'Accounts checked', count: t.checked },
      { measure: 'Not found in billing', count: t.notFound },
      { measure: 'Name differs', count: t.nameDiffers },
      { measure: 'Location differs', count: t.locationDiffers },
      { measure: 'Linked more than once', count: t.duplicates },
      { measure: 'Could not be checked', count: t.lookupFailed },
      { measure: `Billed rate within ${billing.tolerance}% of published`, count: t.ratesWithin },
      { measure: 'Billed above published', count: t.ratesAbove },
      { measure: 'Billed below published', count: t.ratesBelow },
      { measure: 'No published rate for the bill month', count: t.ratesNoPublished },
      { measure: 'No usage to compare', count: t.ratesNoUsage },
    ]
  )

  const rows = []
  ;(billing.flagged || []).forEach((r) => {
    r.issues.forEach((i) => {
      rows.push({
        account: r.account,
        consumer: r.consumerName || '-',
        billingName: r.billing?.name || '-',
        issue: ISSUE_TEXT[i.type] || i.type,
        detail: i.detail,
        month: '',
        billed: null,
        published: null,
        diff: null,
      })
    })
    if (r.rate.status === 'above' || r.rate.status === 'below') {
      rows.push({
        account: r.account,
        consumer: r.consumerName || '-',
        billingName: r.billing?.name || '-',
        issue: RATE_TEXT[r.rate.status],
        detail: `${classLabel(r.rate.classKey)} rate${r.rate.assumedClass ? ' (assumed)' : ''}`,
        month: r.rate.worst.ym,
        billed: r.rate.worst.billed,
        published: r.rate.worst.published,
        diff: frac(r.rate.worst.diffPct),
      })
    }
  })

  addTable(
    workbook,
    meta,
    'Billing Flags',
    [
      { header: 'Account', key: 'account', width: 18 },
      { header: 'Consumer in PRISM', key: 'consumer', width: 26 },
      { header: 'Name in billing', key: 'billingName', width: 26 },
      { header: 'Issue', key: 'issue', width: 26 },
      { header: 'Detail', key: 'detail', width: 60 },
      { header: 'Bill month', key: 'month', width: 12 },
      { header: 'Billed rate (PHP/kWh)', key: 'billed', width: 22, numFmt: RATE_FMT },
      { header: 'Published rate (PHP/kWh)', key: 'published', width: 24, numFmt: RATE_FMT },
      { header: 'Difference', key: 'diff', width: 12, numFmt: '+0.0%;-0.0%;0.0%' },
    ],
    rows
  )
}

// extras = { rates, operations, peak, satisfaction, billing }
export function addExtraSheets(workbook, extras, meta, addTable) {
  if (!extras) return
  addRateSheets(workbook, extras.rates, meta, addTable)
  addOperationsSheet(workbook, extras, meta, addTable)
  addBillingSheets(workbook, extras.billing, meta, addTable)
}