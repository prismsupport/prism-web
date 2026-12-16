import ReportSection from '@/components/reports/ReportSection'
import Alert from '@/components/ui/Alert'
import EmptyState from '@/components/ui/EmptyState'
import InlineLoading from '@/components/ui/InlineLoading'
import { RATE_CLASSES, peso } from '@/lib/billing/powerRates'

const CLASS_BAR = {
  residential: 'bg-blue-600',
  low_voltage: 'bg-amber-400',
  high_voltage: 'bg-green-500',
}

const RANGE_OPTIONS = [
  { value: '6', label: 'Last 6 months' },
  { value: '12', label: 'Last 12 months' },
  { value: '24', label: 'Last 24 months' },
  { value: 'all', label: 'All months' },
]

const TH = 'px-4 py-2.5 font-semibold'
const TD = 'px-4 py-3'

// A rate going up is bad for consumers (red), going down is good (green)
function Change({ change, pct }) {
  if (change == null) return <span className="text-gray-300">—</span>
  if (change === 0) return <span className="text-xs text-gray-400">No change</span>
  const up = change > 0
  return (
    <span className={`whitespace-nowrap text-xs font-semibold ${up ? 'text-red-600' : 'text-green-600'}`}>
      {up ? '▲' : '▼'} {peso(Math.abs(change))}
      {pct != null ? ` (${up ? '+' : ''}${pct}%)` : ''}
    </span>
  )
}

function TableWrap({ children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">{children}</table>
    </div>
  )
}

function Head({ columns }) {
  return (
    <thead>
      <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
        {columns.map((c, i) => (
          <th key={i} scope="col" className={`${TH} ${i > 0 ? 'text-right' : ''}`}>
            {c}
          </th>
        ))}
      </tr>
    </thead>
  )
}

const SELECT =
  'select-control rounded-lg border border-gray-200 px-3 py-1.5 text-sm'

// rates = the object returned by useRatesData()
export default function RatesTab({ rates }) {
  const { data, loading, error, months, setMonths, month, setMonth } = rates

  if (loading && !data) {
    return (
      <div className="space-y-4">
        {info}
        <InlineLoading text="Loading power rates…" />
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="space-y-4">
        {info}
        <Alert className="mb-0">{error}</Alert>
      </div>
    )
  }

  if (!data?.hasData) {
    return (
      <div className="space-y-4">
        {info}
        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
          <EmptyState
            title="No power rates saved yet"
            description="Monthly rates appear here once the Owner saves them under Billing Integration → Power Rates."
          />
        </div>
      </div>
    )
  }

  const { comparison, byClass, components } = data
  const maxRate = Math.max(...comparison.rows.map((r) => r.rate), 0.0001)
  const allRates = data.months.flatMap((m) => Object.values(m.classes).map((c) => c.rate))
  const chartMax = Math.max(...allRates, 0.0001)
  const newestFirst = [...data.months].reverse()
  const classesWithComponents = RATE_CLASSES.filter((c) => components[c.key])

  return (
    <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-white p-4">
        <label className="flex items-center gap-2">
          <span className="text-xs font-bold tracking-wide text-gray-500">MONTH</span>
          <select
            value={data.selectedMonth || ''}
            onChange={(e) => setMonth(e.target.value)}
            className={SELECT}
          >
            {data.monthOptions.map((ym) => (
              <option key={ym} value={ym}>
                {data.months.find((m) => m.ym === ym)?.label || ym}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-xs font-bold tracking-wide text-gray-500">SHOW</span>
          <select
            value={months == null ? 'all' : String(months)}
            onChange={(e) => setMonths(e.target.value === 'all' ? null : Number(e.target.value))}
            className={SELECT}
          >
            {RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Headline rates for the selected month */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {RATE_CLASSES.map((c) => {
          const row = comparison.rows.find((r) => r.key === c.key)
          return (
            <div key={c.key} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-400">
                <span className={`h-2.5 w-2.5 rounded-full ${CLASS_BAR[c.key]}`} />
                {c.label} · {data.selectedLabel}
              </p>
              <p className="font-display mt-3 text-3xl font-extrabold tabular-nums text-gray-900">
                {row ? peso(row.rate) : 'Not set'}
              </p>
              {row && (
                <p className="mt-0.5 text-xs">
                  <Change change={row.change} pct={row.pct} />
                </p>
              )}
            </div>
          )
        })}
      </div>

      {/* Class comparison */}
      <ReportSection
        title="Comparison Across Consumer Classes"
        description={`Rate per kWh for ${data.selectedLabel}, with the change from the previous month and the difference from the Residential rate.`}
      >
        <TableWrap>
          <Head
            columns={['Consumer class', 'Rate per kWh', 'Change vs last month', 'Difference from Residential', 'Ratio to Residential']}
          />
          <tbody>
            {comparison.rows.map((r) => (
              <tr key={r.key} className="border-b border-gray-100 last:border-0">
                <td className={TD}>
                  <p className="flex items-center gap-2 font-medium text-gray-900">
                    <span className={`h-2.5 w-2.5 rounded-full ${CLASS_BAR[r.key]}`} />
                    {r.label}
                  </p>
                  <p className="text-xs text-gray-400">{r.hint}</p>
                  <div className="mt-1.5 h-1.5 w-full max-w-[14rem] rounded-full bg-gray-100">
                    <div
                      className={`h-1.5 rounded-full ${CLASS_BAR[r.key]}`}
                      style={{ width: `${(r.rate / maxRate) * 100}%` }}
                    />
                  </div>
                </td>
                <td className={`${TD} text-right font-display font-bold tabular-nums text-gray-900`}>
                  {peso(r.rate)}
                </td>
                <td className={`${TD} text-right`}>
                  <Change change={r.change} pct={r.pct} />
                </td>
                <td className={`${TD} text-right tabular-nums text-gray-700`}>
                  {r.vsResidential == null
                    ? '—'
                    : `${r.vsResidential > 0 ? '+' : r.vsResidential < 0 ? '-' : ''}${peso(Math.abs(r.vsResidential))}`}
                </td>
                <td className={`${TD} text-right tabular-nums text-gray-700`}>
                  {r.ratioToResidential == null ? '—' : `${r.ratioToResidential.toFixed(2)}×`}
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {comparison.rows.length > 1 && (
          <p className="mt-4 text-xs text-gray-500">
            Highest: <span className="font-semibold text-gray-700">{comparison.highest.label}</span>{' '}
            ({peso(comparison.highest.rate)}) · Lowest:{' '}
            <span className="font-semibold text-gray-700">{comparison.lowest.label}</span>{' '}
            ({peso(comparison.lowest.rate)}) · Spread:{' '}
            <span className="font-semibold text-gray-700">{peso(comparison.spread)}</span>
          </p>
        )}
      </ReportSection>

      {/* Trend */}
      <ReportSection
        title="Rate Trend"
        description="Total rate per kWh, month by month, for each consumer class. Bars share one scale so classes can be compared."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {RATE_CLASSES.map((c) => {
            const info = byClass[c.key]
            return (
              <div key={c.key}>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <span className={`h-2.5 w-2.5 rounded-full ${CLASS_BAR[c.key]}`} />
                  {c.label}
                </p>
                {!info.hasData ? (
                  <p className="text-xs text-gray-400">No rates saved for this class.</p>
                ) : (
                  <>
                    <div className="flex h-28 items-end gap-1">
                      {info.series.map((s) => (
                        <div
                          key={s.ym}
                          title={`${s.label}: ${peso(s.rate)}`}
                          className="flex h-full flex-1 items-end"
                        >
                          <div
                            className={`w-full rounded-t ${CLASS_BAR[c.key]} ${
                              s.ym === data.selectedMonth ? '' : 'opacity-60'
                            }`}
                            style={{ height: `${Math.max(3, (s.rate / chartMax) * 100)}%` }}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 flex gap-1">
                      {info.series.map((s, i) => (
                        <span
                          key={s.ym}
                          className="flex-1 truncate text-center text-[10px] text-gray-400"
                        >
                          {info.series.length <= 6 || i % 2 === 0 ? s.ym.slice(2) : ''}
                        </span>
                      ))}
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-gray-500">
                      <div className="flex justify-between">
                        <dt>Average</dt>
                        <dd className="font-semibold tabular-nums text-gray-700">{peso(info.average)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Highest ({info.highest.ym})</dt>
                        <dd className="font-semibold tabular-nums text-gray-700">{peso(info.highest.rate)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Lowest ({info.lowest.ym})</dt>
                        <dd className="font-semibold tabular-nums text-gray-700">{peso(info.lowest.rate)}</dd>
                      </div>
                    </dl>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </ReportSection>

      {/* Monthly summary */}
      <ReportSection
        title="Monthly Power Rate Summary"
        description="Every month shown, newest first. Change is compared with the previous saved month of the same class."
      >
        <TableWrap>
          <Head
            columns={[
              'Month',
              ...RATE_CLASSES.flatMap((c) => [c.label, `${c.label} change`]),
              'Advisory',
            ]}
          />
          <tbody>
            {newestFirst.map((m) => (
              <tr
                key={m.ym}
                className={`border-b border-gray-100 last:border-0 ${
                  m.ym === data.selectedMonth ? 'bg-blue-50/40' : ''
                }`}
              >
                <td className={`${TD} whitespace-nowrap font-medium text-gray-900`}>{m.label}</td>
                {RATE_CLASSES.flatMap((c) => {
                  const entry = m.classes[c.key]
                  return [
                    <td key={`${c.key}-r`} className={`${TD} text-right tabular-nums text-gray-900`}>
                      {entry ? peso(entry.rate) : '—'}
                    </td>,
                    <td key={`${c.key}-c`} className={`${TD} text-right`}>
                      {entry ? <Change change={entry.change} pct={entry.pct} /> : <span className="text-gray-300">—</span>}
                    </td>,
                  ]
                })}
                <td className={`${TD} text-right text-xs`}>
                  {m.advisoryPosted ? (
                    <span className="rounded bg-green-50 px-1.5 py-0.5 font-bold text-green-700">POSTED</span>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </ReportSection>

      {/* Charge breakdown */}
      <ReportSection
        title="Charge Breakdown"
        description={`Individual charges that make up each total for ${data.selectedLabel}. Only classes saved with a breakdown are listed.`}
      >
        {classesWithComponents.length === 0 ? (
          <p className="text-sm text-gray-500">
            No charge breakdown was saved for this month. Add charges under Billing Integration →
            Power Rates to see them here.
          </p>
        ) : (
          <div className="space-y-6">
            {classesWithComponents.map((c) => (
              <div key={c.key}>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <span className={`h-2.5 w-2.5 rounded-full ${CLASS_BAR[c.key]}`} />
                  {c.label}
                </p>
                <TableWrap>
                  <Head columns={['Charge', 'Amount per kWh', 'Share of total', 'Change vs last month']} />
                  <tbody>
                    {components[c.key].map((x) => (
                      <tr key={x.label} className="border-b border-gray-100 last:border-0">
                        <td className={`${TD} text-gray-900`}>{x.label}</td>
                        <td className={`${TD} text-right tabular-nums text-gray-900`}>{peso(x.amount)}</td>
                        <td className={`${TD} text-right tabular-nums text-gray-600`}>
                          {x.share == null ? '—' : `${x.share}%`}
                        </td>
                        <td className={`${TD} text-right`}>
                          <Change change={x.change} pct={null} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            ))}
          </div>
        )}
      </ReportSection>
    </div>
  )
}