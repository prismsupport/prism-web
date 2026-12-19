'use client'

import { useState } from 'react'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'
import SegmentedControl from '@/components/ui/SegmentedControl'
import { RANGES } from '@/lib/reports/constants'
import { resolvePeriod, dateRangeError } from '@/lib/reports/helpers'
import { formatDateTime, DATETIME_FULL } from '@/lib/format'

const DATE_INPUT =
  'rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-600'

function dateText(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function periodText(from, to) {
  if (!from && !to) return 'All time (every report)'
  return `${from ? dateText(from) : 'the first report'} to ${to ? dateText(to) : 'today'}`
}

// kind     = 'xlsx' | 'pdf'
// initial  = { rangeKey, customFrom, customTo, compare } from the page
// filters  = the page's filter list (to show the ones in effect)
// billing  = the billing check result, or null
// ratesText = text about the months the rates part will cover, or ''
// onConfirm({ rangeKey, customFrom, customTo, compare })
export default function ExportDialog({
  kind,
  initial,
  filters,
  isOwner,
  billing,
  ratesText,
  exporting,
  onConfirm,
  onClose,
}) {
  const [rangeKey, setRangeKey] = useState(initial.rangeKey)
  const [customFrom, setCustomFrom] = useState(initial.customFrom)
  const [customTo, setCustomTo] = useState(initial.customTo)
  const [compare, setCompare] = useState(initial.compare)

  const { from, to } = resolvePeriod(rangeKey, customFrom, customTo)
  const dateError = dateRangeError(from, to)
  const customMissing = rangeKey === 'custom' && !customFrom && !customTo
  const compareOn = compare && rangeKey !== 'all'
  const period = periodText(from, to)
  const label = kind === 'pdf' ? 'PDF' : 'Excel'

  const activeFilters = filters
    .filter((f) => f.value !== (f.defaultValue ?? 'all'))
    .map((f) => `${f.label}: ${f.options.find((o) => o.value === f.value)?.label ?? f.value}`)

  const rows = [
    ['Outage, repair, location and lineman reports', `${period}${activeFilters.length ? ', with the filters above' : ''}`],
    ['Operational summaries', `${period}. Peak times and satisfaction also follow the filters. Open ticket aging is as of today.`],
    ['Power rates', ratesText || 'No power rates saved yet.'],
  ]
  if (isOwner) {
    rows.push([
      'Billing discrepancy check',
      billing
        ? `Included. Checked ${formatDateTime(billing.checkedAt, DATETIME_FULL)}, ${billing.totals.checked} of ${billing.totals.linked} linked accounts. Not limited by the period.`
        : 'Not included. Run the check on the Billing tab first if you want it in the file.',
    ])
  }

  return (
    <Modal title={`Export to ${label}`} onClose={onClose} size="xxl" warnOnClose={false}>
      <p className="-mt-2 mb-4 text-sm text-gray-500">
        Choose the period this file will cover. This does not change the period shown on the page.
      </p>

      <p className="mb-1.5 text-xs font-bold tracking-wide text-gray-600">PERIOD</p>
      <SegmentedControl options={RANGES} value={rangeKey} onChange={setRangeKey} disabled={exporting} />

      {rangeKey === 'custom' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Start date"
            value={customFrom}
            max={customTo || undefined}
            onChange={(e) => setCustomFrom(e.target.value)}
            className={DATE_INPUT}
          />
          <span className="text-sm text-gray-400">to</span>
          <input
            type="date"
            aria-label="End date"
            value={customTo}
            min={customFrom || undefined}
            onChange={(e) => setCustomTo(e.target.value)}
            className={DATE_INPUT}
          />
        </div>
      )}

      <label
        className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-gray-600"
        title={rangeKey === 'all' ? 'Not available for All time' : undefined}
      >
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={compareOn}
          disabled={rangeKey === 'all'}
          onChange={(e) => setCompare(e.target.checked)}
        />
        Compare with previous period
      </label>

      <Alert tone={dateError || customMissing ? 'error' : 'info'} className="mb-0 mt-4">
        {dateError || (customMissing ? 'Choose a start and end date.' : `This file will cover: ${period}.`)}
      </Alert>

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-bold tracking-wide text-gray-600">FILTERS IN EFFECT</p>
        {activeFilters.length === 0 ? (
          <p className="text-sm text-gray-500">None. Every location, category, priority and status is included.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {activeFilters.map((text) => (
              <span key={text} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {text}
              </span>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-gray-400">Change filters on the page before exporting.</p>
      </div>

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-bold tracking-wide text-gray-600">WHAT EACH PART COVERS</p>
        <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 text-sm">
          {rows.map(([name, text]) => (
            <div key={name} className="px-4 py-2.5">
              <dt className="font-medium text-gray-900">{name}</dt>
              <dd className="text-xs text-gray-500">{text}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button type="button" variant="outline" dim={false} onClick={onClose} disabled={exporting}>
          Cancel
        </Button>
        <Button
          type="button"
          disabled={exporting || Boolean(dateError) || customMissing}
          onClick={() => onConfirm({ rangeKey, customFrom, customTo, compare: compareOn })}
        >
          {exporting ? 'Preparing…' : `Export ${label}`}
        </Button>
      </div>
    </Modal>
  )
}