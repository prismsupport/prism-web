'use client'

import { useState } from 'react'
import ReportSection from '@/components/reports/ReportSection'
import MiniStat from '@/components/reports/MiniStat'
import Alert from '@/components/ui/Alert'
import Button from '@/components/ui/Button'
import Pagination from '@/components/ui/Pagination'
import { formatDateTime, DATETIME_FULL } from '@/lib/format'
import { RATE_CLASSES, peso, monthLabel } from '@/lib/billing/powerRates'
import usePagination from '@/lib/usePagination'

const TH = 'px-4 py-2.5 font-semibold'
const TD = 'px-4 py-3'

const ISSUE_LABEL = {
  not_found: { text: 'Not found in billing', cls: 'bg-red-50 text-red-700' },
  name_differs: { text: 'Name differs', cls: 'bg-amber-50 text-amber-700' },
  location_differs: { text: 'Location differs', cls: 'bg-amber-50 text-amber-700' },
  duplicate: { text: 'Linked more than once', cls: 'bg-purple-50 text-purple-700' },
  lookup_failed: { text: 'Could not check', cls: 'bg-gray-100 text-gray-600' },
}

const RATE_STATUS = {
  within: { text: 'Within range', cls: 'bg-green-50 text-green-700' },
  above: { text: 'Billed above published', cls: 'bg-red-50 text-red-700' },
  below: { text: 'Billed below published', cls: 'bg-amber-50 text-amber-700' },
  no_rate: { text: 'No published rate', cls: 'bg-gray-100 text-gray-600' },
}

const className = (key) => RATE_CLASSES.find((c) => c.key === key)?.label || '—'

function sortRateIssues(rows, sort) {
  return [...rows].sort((a, b) => {
    if (sort === 'difference-asc') {
      return Math.abs(a.rate.worst.diffPct ?? 0) - Math.abs(b.rate.worst.diffPct ?? 0)
    }
    if (sort === 'month-desc') return b.rate.worst.ym.localeCompare(a.rate.worst.ym)
    if (sort === 'billed-desc') return b.rate.worst.billed - a.rate.worst.billed
    if (sort === 'account-asc') {
      return String(a.account).localeCompare(String(b.account), undefined, { numeric: true })
    }
    return Math.abs(b.rate.worst.diffPct ?? 0) - Math.abs(a.rate.worst.diffPct ?? 0)
  })
}

function Pill({ cls, children }) {
  return <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-bold ${cls}`}>{children}</span>
}

function signedPct(v) {
  if (v == null) return '—'
  return `${v > 0 ? '+' : ''}${v}%`
}

function Table({ columns, children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            {columns.map((c, i) => (
              <th key={i} scope="col" className={TH}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

// check = the object returned by useBillingCheck()
export default function BillingTab({ check }) {
  const { result, running, progress, error, run, stop, testResult, testing, testError, runTest } = check
  const [testAccount, setTestAccount] = useState('')

  const flagged = result?.flagged || []
  const accountIssues = flagged.filter((r) => r.issues.length > 0)
  const rateIssues = flagged.filter((r) => r.rate.status === 'above' || r.rate.status === 'below')
  const [rateResultFilter, setRateResultFilter] = useState('all')
  const [rateClassFilter, setRateClassFilter] = useState('all')
  const [rateSort, setRateSort] = useState('difference-desc')
  const filteredRateIssues = rateIssues.filter(
    (r) =>
      (rateResultFilter === 'all' || r.rate.status === rateResultFilter) &&
      (rateClassFilter === 'all' || r.rate.classKey === rateClassFilter),
  )
  const ratePagination = usePagination(sortRateIssues(filteredRateIssues, rateSort))
  const t = result?.totals

  return (
    <div className="space-y-4">

      {/* Run */}
      <ReportSection
        title="Billing Discrepancy Check"
        description={`Checks every linked account, 40 at a time. Large cooperatives can take a few minutes. A billed rate is flagged when it is more than ${result?.tolerance ?? 10}% away from the published rate for that month and class.`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={run} disabled={running} dim={false}>
            {running ? 'Checking…' : result ? 'Run the check again' : 'Run billing check'}
          </Button>
          {running && (
            <Button type="button" variant="outline" dim={false} onClick={stop}>
              Stop
            </Button>
          )}
          {result && !running && (
            <p className="text-xs text-gray-400">
              Last run {formatDateTime(result.checkedAt, DATETIME_FULL)}
              {result.connection?.status && result.connection.status !== 'connected'
                ? ' · The last connection test did not pass, so results may be incomplete.'
                : ''}
            </p>
          )}
        </div>

        {running && (
          <div className="mt-4" role="status" aria-live="polite">
            <p className="text-xs text-gray-500">
              {progress
                ? `${progress.checked} of ${progress.total} accounts checked. Results below update as the check goes on.`
                : 'Starting the check…'}
            </p>
            <div className="mt-2 h-1.5 w-full max-w-md rounded-full bg-gray-100">
              <div
                className="h-1.5 rounded-full bg-blue-600 transition-all"
                style={{ width: `${progress?.total ? (progress.checked / progress.total) * 100 : 3}%` }}
              />
            </div>
          </div>
        )}

        {error && <Alert className="mb-0 mt-4">{error}</Alert>}
        {result?.partial && !running && (
          <Alert tone="warning" className="mb-0 mt-4">
            The check did not cover every linked account ({result.totals.checked} of{' '}
            {result.totals.linked}). Run it again to check all of them.
          </Alert>
        )}
      </ReportSection>

      {result && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <MiniStat label="Accounts checked" value={t.checked} foot={`of ${t.linked} linked`} />
            <MiniStat label="Not found" value={t.notFound} tone={t.notFound > 0 ? 'text-red-600' : 'text-gray-900'} />
            <MiniStat label="Name differs" value={t.nameDiffers} tone={t.nameDiffers > 0 ? 'text-amber-600' : 'text-gray-900'} />
            <MiniStat label="Location differs" value={t.locationDiffers} tone={t.locationDiffers > 0 ? 'text-amber-600' : 'text-gray-900'} />
            <MiniStat label="Linked more than once" value={t.duplicates} tone={t.duplicates > 0 ? 'text-purple-700' : 'text-gray-900'} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <MiniStat label="Rate within range" value={t.ratesWithin} tone="text-green-700" />
            <MiniStat label="Billed above published" value={t.ratesAbove} tone={t.ratesAbove > 0 ? 'text-red-600' : 'text-gray-900'} />
            <MiniStat label="Billed below published" value={t.ratesBelow} tone={t.ratesBelow > 0 ? 'text-amber-600' : 'text-gray-900'} />
            <MiniStat label="Not compared" value={t.ratesNoPublished + t.ratesNoUsage + t.lookupFailed} foot="No published rate, no usage, or not reachable" />
          </div>

          <ReportSection
            title="Account Discrepancies"
            description="Linked accounts where PRISM and the billing system do not agree."
          >
            {accountIssues.length === 0 ? (
              <p className="text-sm text-gray-500">No account discrepancies in the accounts checked.</p>
            ) : (
              <Table columns={['Account', 'Consumer in PRISM', 'Billing system', 'Issues']}>
                {accountIssues.map((r) => (
                  <tr key={r.account} className="border-b border-gray-100 align-top last:border-0">
                    <td className={`${TD} font-medium text-gray-900`}>{r.account}</td>
                    <td className={`${TD} text-gray-700`}>{r.consumerName || '—'}</td>
                    <td className={`${TD} text-gray-700`}>
                      {r.billing ? (
                        <>
                          <p>{r.billing.name || '—'}</p>
                          <p className="text-xs text-gray-400">
                            {[r.billing.barangay, r.billing.municipality].filter(Boolean).join(', ') || '—'}
                          </p>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={TD}>
                      <div className="space-y-1.5">
                        {r.issues.map((i, n) => (
                          <div key={n}>
                            <Pill cls={ISSUE_LABEL[i.type].cls}>{ISSUE_LABEL[i.type].text}</Pill>
                            <p className="mt-0.5 text-xs text-gray-500">{i.detail}</p>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </ReportSection>

          <ReportSection
            title="Published Rate vs Billed Rate"
            description="Billed rate = amount due ÷ kWh used on the account's latest bills. It is compared with the rate published for that month. The bill furthest from the published rate is shown for each account."
          >
            {rateIssues.length === 0 ? (
              <p className="text-sm text-gray-500">No billed rate is outside the allowed range in the accounts checked.</p>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-wide text-gray-500">RESULT</span>
                    <select
                      value={rateResultFilter}
                      onChange={(e) => {
                        setRateResultFilter(e.target.value)
                        ratePagination.setPage(1)
                      }}
                      className="select-control rounded-lg border border-gray-200 px-3 py-1.5 text-sm"
                    >
                      <option value="all">All discrepancies</option>
                      <option value="above">Billed above published</option>
                      <option value="below">Billed below published</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-wide text-gray-500">CLASS</span>
                    <select
                      value={rateClassFilter}
                      onChange={(e) => {
                        setRateClassFilter(e.target.value)
                        ratePagination.setPage(1)
                      }}
                      className="select-control rounded-lg border border-gray-200 px-3 py-1.5 text-sm"
                    >
                      <option value="all">All classes</option>
                      {RATE_CLASSES.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-wide text-gray-500">SORT</span>
                    <select
                      value={rateSort}
                      onChange={(e) => {
                        setRateSort(e.target.value)
                        ratePagination.setPage(1)
                      }}
                      className="select-control rounded-lg border border-gray-200 px-3 py-1.5 text-sm"
                    >
                      <option value="difference-desc">Largest difference</option>
                      <option value="difference-asc">Smallest difference</option>
                      <option value="month-desc">Latest bill month</option>
                      <option value="billed-desc">Highest billed rate</option>
                      <option value="account-asc">Account number</option>
                    </select>
                  </label>
                </div>
                {filteredRateIssues.length === 0 ? (
                  <p className="text-sm text-gray-500">No discrepancies match these filters.</p>
                ) : (
                  <>
                    <Table columns={['Account', 'Consumer', 'Bill month', 'Class', 'Billed rate', 'Published rate', 'Difference', 'Result']}>
                      {ratePagination.pageItems.map((r) => (
                        <tr key={r.account} className="border-b border-gray-100 last:border-0">
                          <td className={`${TD} font-medium text-gray-900`}>{r.account}</td>
                          <td className={`${TD} text-gray-700`}>{r.consumerName || '—'}</td>
                          <td className={`${TD} whitespace-nowrap text-gray-700`}>{monthLabel(r.rate.worst.ym)}</td>
                          <td className={`${TD} text-gray-700`}>
                            {className(r.rate.classKey)}
                            {r.rate.assumedClass && <span className="text-xs text-gray-400"> (assumed)</span>}
                          </td>
                          <td className={`${TD} tabular-nums text-gray-900`}>{peso(r.rate.worst.billed)}</td>
                          <td className={`${TD} tabular-nums text-gray-900`}>{peso(r.rate.worst.published)}</td>
                          <td className={`${TD} font-semibold tabular-nums ${r.rate.status === 'above' ? 'text-red-600' : 'text-amber-600'}`}>
                            {signedPct(r.rate.worst.diffPct)}
                          </td>
                          <td className={TD}>
                            <Pill cls={RATE_STATUS[r.rate.status].cls}>{RATE_STATUS[r.rate.status].text}</Pill>
                          </td>
                        </tr>
                      ))}
                    </Table>
                    <Pagination {...ratePagination.paginationProps} />
                  </>
                )}
              </>
            )}
            <p className="mt-4 text-xs text-gray-400">
              Commercial accounts are compared with the Low Voltage rate because the billing system
              does not say whether they are Low or High Voltage.
            </p>
          </ReportSection>
        </>
      )}

      {/* Test one account */}
      <ReportSection
        title="Test One Account"
        description="Type an account number that exists in your billing system to see how its latest bills compare with your published rates. The number is not saved."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (testAccount.trim()) runTest(testAccount.trim())
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            value={testAccount}
            onChange={(e) => setTestAccount(e.target.value)}
            placeholder="Enter an existing account number"
            aria-label="Test account number"
            className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm placeholder-gray-400"
          />
          <Button type="submit" variant="neutral" dim={50} disabled={testing || !testAccount.trim()} className="sm:shrink-0">
            {testing ? 'Testing…' : 'Test account'}
          </Button>
        </form>

        {testError && <Alert className="mb-0 mt-4">{testError}</Alert>}

        {testResult && !testResult.found && (
          <Alert tone="warning" className="mb-0 mt-4">
            {testResult.message}
          </Alert>
        )}

        {testResult?.found && (
          <div className="mt-5">
            <dl className="mb-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-gray-400">Account holder</dt>
                <dd className="font-medium text-gray-900">{testResult.holder || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400">Location</dt>
                <dd className="font-medium text-gray-900">{testResult.location || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400">Compared with</dt>
                <dd className="font-medium text-gray-900">
                  {testResult.classKey ? `${className(testResult.classKey)} rate` : `No rate class for "${testResult.accountType}"`}
                  {testResult.assumedClass && <span className="text-xs font-normal text-gray-400"> (assumed)</span>}
                </dd>
              </div>
            </dl>

            {testResult.items.length === 0 ? (
              <p className="text-sm text-gray-500">
                This account has no bills with kWh used, so no rate could be compared.
              </p>
            ) : (
              <Table columns={['Bill month', 'kWh used', 'Amount due', 'Billed rate', 'Published rate', 'Difference', 'Result']}>
                {testResult.items.map((i) => (
                  <tr key={i.ym} className="border-b border-gray-100 last:border-0">
                    <td className={`${TD} whitespace-nowrap font-medium text-gray-900`}>{monthLabel(i.ym)}</td>
                    <td className={`${TD} tabular-nums text-gray-700`}>{i.kwh}</td>
                    <td className={`${TD} tabular-nums text-gray-700`}>₱{i.amount.toFixed(2)}</td>
                    <td className={`${TD} tabular-nums text-gray-900`}>{peso(i.billed)}</td>
                    <td className={`${TD} tabular-nums text-gray-900`}>{i.published == null ? '—' : peso(i.published)}</td>
                    <td className={`${TD} tabular-nums text-gray-700`}>{signedPct(i.diffPct)}</td>
                    <td className={TD}>
                      <Pill cls={RATE_STATUS[i.status].cls}>{RATE_STATUS[i.status].text}</Pill>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        )}
      </ReportSection>
    </div>
  )
}