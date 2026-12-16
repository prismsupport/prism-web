import ReportSection from '@/components/reports/ReportSection'
import MiniStat from '@/components/reports/MiniStat'
import BarList from '@/components/dashboard/BarList'
import Alert from '@/components/ui/Alert'
import InlineLoading from '@/components/ui/InlineLoading'
import { formatMinutes } from '@/lib/performance'
import { formatDuration } from '@/lib/stageTimes'
import { buildPeakTimes, buildSatisfaction } from '@/lib/reports/loadOperations'

const pct = (v) => (v == null ? '—' : `${v}%`)

function hoursText(hours) {
  if (hours == null) return '—'
  return formatDuration(hours * 60)
}

// Shows the error of a section, or its content
function Section({ title, description, state, className, children }) {
  return (
    <ReportSection title={title} description={description} className={className}>
      {state?.error ? <Alert className="mb-0">{state.error}</Alert> : children}
    </ReportSection>
  )
}

function HeadlineCard({ label, value, foot, tone = 'text-gray-900', marker = 'bg-gray-400' }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-400">
        <span className={`h-2.5 w-2.5 rounded-full ${marker}`} />
        {label}
      </p>
      <p className={`font-display mt-3 text-3xl font-extrabold tabular-nums ${tone}`}>{value}</p>
      {foot && <p className="mt-0.5 text-xs text-gray-500">{foot}</p>}
    </div>
  )
}

// operations = the object returned by useOperationsData()
// data = the Reports page data (used for peak times and satisfaction)
export default function OperationsTab({ operations, data }) {
  const { data: ops, loading, error } = operations

  if (loading && !ops) {
    return (
      <div className="space-y-4">
        <InlineLoading text="Loading operational summaries…" />
      </div>
    )
  }

  if (error && !ops) {
    return (
      <div className="space-y-4">
        <Alert className="mb-0">{error}</Alert>
      </div>
    )
  }

  if (!ops) return null

  const { quality, aging, advisories, faq, consumers } = ops
  const peak = buildPeakTimes(data?.tickets)
  const sat = buildSatisfaction(data?.linemen)
  const maxHour = Math.max(...peak.hours.map((h) => h.count), 1)
  const maxDay = Math.max(...peak.days.map((d) => d.count), 1)

  return (
    <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>

      {/* Headline numbers */}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <HeadlineCard
          label="QA rejection rate"
          value={quality?.error ? '—' : pct(quality.rejectionRate)}
          tone={quality?.rejectionRate > 20 ? 'text-red-600' : 'text-gray-900'}
          foot={quality?.error ? '' : `${quality.rejected} of ${quality.reviews} reviews`}
        marker="bg-red-500"
        />
      <HeadlineCard
          label="Jobs transferred"
          value={quality?.error ? '—' : quality.transferred}
          foot={quality?.error ? '' : `${pct(quality.transferRate)} of ${quality.jobOrders} job orders`}
        marker="bg-blue-500"
        />
      <HeadlineCard
          label="Open tickets now"
          value={aging?.error ? '—' : aging.total}
          foot={aging?.error ? '' : `Oldest: ${hoursText(aging.oldestHours)}`}
        marker="bg-amber-500"
        />
      <HeadlineCard
          label="Consumer rating"
          value={sat.average != null ? `★ ${sat.average.toFixed(1)}` : '—'}
          foot={`${sat.count} rating${sat.count === 1 ? '' : 's'}`}
        marker="bg-amber-400"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Aging */}
        <Section
          title="Open Ticket Aging"
          description="Tickets not yet resolved or declined, by how long they have been open. A Master Ticket counts from when it was created."
          state={aging}
        >
          {aging && !aging.error && (
            <>
              <BarList
                rows={aging.buckets.map((b) => [b.label, b.count, b.bar])}
                showRank={false}
                showShare
                emptyTitle="No open tickets"
                emptyDescription="Every ticket is resolved or declined."
              />
              {aging.total > 0 && (
                <p className="mt-4 text-xs text-gray-500">
                  Average age: <span className="font-semibold text-gray-700">{hoursText(aging.averageHours)}</span>
                  {' · '}Oldest:{' '}
                  <span className="font-semibold text-gray-700">{hoursText(aging.oldestHours)}</span>
                </p>
              )}
            </>
          )}
        </Section>

        {/* QA and job orders */}
        <Section
          title="QA Review and Job Orders"
          description="Supervisor decisions on completed repairs, and job orders that had to be redone or moved."
          state={quality}
        >
          {quality && !quality.error && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <MiniStat label="Approved" value={quality.approved} tone="text-green-700" />
                <MiniStat label="Rejected" value={quality.rejected} tone="text-red-600" />
                <MiniStat label="Job orders" value={quality.jobOrders} />
              </div>
              <div className="mt-5">
                <BarList
                  rows={[
                    ['Transferred to another lineman', quality.transferred, 'bg-blue-500'],
                    ['Sent back after QA', quality.sentBackAfterQa, 'bg-red-400'],
                    ['Reopened by supervisor', quality.reopenedBySupervisor, 'bg-amber-400'],
                    ['Reopened at consumer request', quality.reopenedByConsumer, 'bg-orange-500'],
                  ]}
                  showRank={false}
                  emptyTitle="Nothing redone"
                  emptyDescription="No job orders were transferred or reopened."
                />
              </div>
              {quality.truncated && (
                <p className="mt-3 text-xs text-amber-700">More than 20,000 records matched, so figures cover the most recent ones.</p>
              )}
            </>
          )}
        </Section>
      </div>

      {/* Peak times */}
      <ReportSection
        title="Peak Reporting Times"
        description="When consumers file reports, in Philippine time. Follows the period and filters."
      >
        {peak.total === 0 ? (
          <p className="text-sm text-gray-500">No reports in this selection.</p>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">By hour of day</p>
              <div className="flex h-32 items-end gap-1">
                {peak.hours.map((h) => (
                  <div key={h.hour} title={`${h.label}: ${h.count}`} className="flex h-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t ${h.hour === peak.peakHour.hour ? 'bg-blue-700' : 'bg-blue-200'}`}
                      style={{ height: `${h.count > 0 ? Math.max(3, (h.count / maxHour) * 100) : 0}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex gap-1">
                {peak.hours.map((h) => (
                  <span key={h.hour} className="flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-gray-400">
                    {h.hour % 6 === 0 ? h.label : ''}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Busiest hour: <span className="font-semibold text-gray-700">{peak.peakHour.label}</span>{' '}
                ({peak.peakHour.count} reports)
              </p>
            </div>

            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">By day of week</p>
              <div className="space-y-2.5">
                {peak.days.map((d) => (
                  <div key={d.day}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-gray-600">{d.day}</span>
                      <span className="font-semibold tabular-nums text-gray-900">{d.count}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-gray-100">
                      <div
                        className={`h-1.5 rounded-full ${d.day === peak.peakDay.day ? 'bg-blue-700' : 'bg-blue-300'}`}
                        style={{ width: `${(d.count / maxDay) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Busiest day: <span className="font-semibold text-gray-700">{peak.peakDay.day}</span>
              </p>
            </div>
          </div>
        )}
      </ReportSection>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Advisories */}
        <Section
          title="Advisories"
          description="Advisories dated inside the period, by status and category."
          state={advisories}
          className="lg:col-span-3"
        >
          {advisories && !advisories.error && (
            <>
              <div className="grid grid-cols-4 gap-3">
                <MiniStat label="Total" value={advisories.total} />
                <MiniStat label="Upcoming" value={advisories.upcoming} tone="text-amber-600" />
                <MiniStat label="Active" value={advisories.active} tone="text-green-600" />
                <MiniStat label="Completed" value={advisories.completed} />
              </div>
              <div className="mt-5">
                <BarList
                  rows={advisories.byCategory.map(([label, n]) => [label, n])}
                  emptyTitle="No advisories in this period"
                  emptyDescription="Advisories appear here once they are published."
                />
              </div>
              {advisories.interruptions > 0 && (
                <p className="mt-4 text-xs text-gray-500">
                  Power interruptions with an end time: {advisories.interruptions} · Average length:{' '}
                  <span className="font-semibold text-gray-700">{formatMinutes(advisories.averageLengthMinutes)}</span>
                  {' · '}Longest:{' '}
                  <span className="font-semibold text-gray-700">{formatMinutes(advisories.longestMinutes)}</span>
                </p>
              )}
            </>
          )}
        </Section>

        {/* FAQ */}
        <Section
          title="FAQ and Consumer Questions"
          description="Questions consumers sent in the period, and the FAQ entries the chatbot can use now."
          state={faq}
          className="lg:col-span-2"
        >
          {faq && !faq.error && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <MiniStat label="Received" value={faq.received} />
                <MiniStat label="Answered" value={faq.answered} tone="text-green-700" foot={pct(faq.answeredRate)} footInline />
                <MiniStat label="Pending" value={faq.pending} tone={faq.pending > 0 ? 'text-amber-600' : 'text-gray-900'} />
              </div>
              <dl className="mt-5 divide-y divide-gray-100 rounded-xl border border-gray-100 text-sm">
                <div className="flex justify-between px-4 py-2.5">
                  <dt className="text-gray-500">Average time to answer</dt>
                  <dd className="font-medium text-gray-900">
                    {faq.averageAnswerMinutes == null ? '—' : formatDuration(faq.averageAnswerMinutes)}
                  </dd>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <dt className="text-gray-500">Active FAQ entries</dt>
                  <dd className="font-medium text-gray-900">{faq.entriesActive}</dd>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <dt className="text-gray-500">With a Tagalog version</dt>
                  <dd className="font-medium text-gray-900">{faq.entriesWithTagalog}</dd>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <dt className="text-gray-500">Archived entries</dt>
                  <dd className="font-medium text-gray-900">{faq.entriesArchived}</dd>
                </div>
              </dl>
            </>
          )}
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Satisfaction */}
        <ReportSection
          title="Consumer Satisfaction"
          description="Ratings consumers gave for resolved jobs in this selection. Read the average together with the number of ratings."
          className="lg:col-span-3"
        >
          {sat.count === 0 ? (
            <p className="text-sm text-gray-500">No ratings in this selection.</p>
          ) : (
            <>
              <div className="mb-5 flex items-end gap-3">
                <p className="font-display text-4xl font-extrabold tabular-nums text-gray-900">
                  <span className="text-amber-500">★</span> {sat.average.toFixed(1)}
                </p>
                <p className="pb-1 text-xs text-gray-400">
                  from {sat.count} rating{sat.count === 1 ? '' : 's'} across {sat.rated} lineman
                  {sat.rated === 1 ? '' : 'en'}
                </p>
              </div>
              <BarList
                rows={[5, 4, 3, 2, 1].map((s) => [`${s} ★`, sat.distribution[s], 'bg-amber-400'])}
                showRank={false}
                showShare
                emptyTitle="No ratings"
                emptyDescription=""
              />
            </>
          )}
        </ReportSection>

        {/* Consumers */}
        <Section
          title="Consumers"
          description="Consumer accounts of your cooperative and how many have a billing account linked."
          state={consumers}
          className="lg:col-span-2"
        >
          {consumers && !consumers.error && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <MiniStat label="Registered" value={consumers.total} />
                <MiniStat label="New in period" value={consumers.newInPeriod} tone="text-green-700" />
                <MiniStat label="With linked account" value={consumers.withAccount} foot={pct(consumers.withAccountRate)} />
              </div>
              <p className="mt-5 text-xs text-gray-500">
                {consumers.accounts} approved billing account{consumers.accounts === 1 ? '' : 's'} in total.
              </p>
            </>
          )}
        </Section>
      </div>
    </div>
  )
}