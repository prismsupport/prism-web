'use client'

import { useEffect, useState } from 'react'
import usePagination from '@/lib/usePagination'
import { toast } from '@/lib/toast'
import PageHeader from '@/components/ui/PageHeader'
import Alert from '@/components/ui/Alert'
import { PageLoading } from '@/components/ui/Skeleton'
import SegmentedControl from '@/components/ui/SegmentedControl'
import ExportMenu from '@/components/reports/ExportMenu'
import ReportFilterBar from '@/components/reports/ReportFilterBar'
import OverviewTab from '@/components/reports/tabs/OverviewTab'
import LocationsTab from '@/components/reports/tabs/LocationsTab'
import TimesTab from '@/components/reports/tabs/TimesTab'
import LinemenTab from '@/components/reports/tabs/LinemenTab'
import RatesTab from '@/components/reports/tabs/RatesTab'
import OperationsTab from '@/components/reports/tabs/OperationsTab'
import BillingTab from '@/components/reports/tabs/BillingTab'
import { useBillingCheck } from '@/lib/reports/useBillingCheck'
import { useRatesData } from '@/lib/reports/useRatesData'
import { useOperationsData } from '@/lib/reports/useOperationsData'
import { createClient } from '@/lib/supabase/client'
import { getMyCooperativeId } from '@/lib/supabase/getCooperativeId'
import { loadReportData } from '@/lib/reports/loadReportData'
import { resolvePeriod } from '@/lib/reports/helpers'
import ExportDialog from '@/components/reports/ExportDialog'
import { loadOperationsData, buildPeakTimes, buildSatisfaction } from '@/lib/reports/loadOperations'
import {
  buildRatesFindings,
  buildOperationsFindings,
  buildBillingFindings,
} from '@/lib/reports/buildExtraFindings'
import useCooperativeProfile from '@/lib/supervisor/useCooperativeProfile'
import { loadLogoImage } from '@/lib/reports/loadLogoImage'
import { exportReportToExcel } from '@/lib/reports/exportExcel'
import { exportReportToPdf } from '@/lib/reports/exportPdf'
import { usePermissions } from '@/lib/supervisor/PermissionsContext'
import { useStatusLabels } from '@/lib/workflow/StatusLabelsContext'
import { TABS } from '@/lib/reports/constants'
import { buildReportFilters } from '@/lib/reports/filterOptions'
import { buildPeriodLabel, buildExportMeta } from '@/lib/reports/exportMeta'
import { useReportsData } from '@/lib/reports/useReportsData'

export default function ReportsPage() {
  const [exporting, setExporting] = useState(false)
  const [exportKind, setExportKind] = useState(null) // null | 'xlsx' | 'pdf'
  const { name: coopName, logoUrl } = useCooperativeProfile()
  const [tab, setTab] = useState('overview')

  const [rangeKey, setRangeKey] = useState('7')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [municipality, setMunicipality] = useState('all')
  const [barangay, setBarangay] = useState('all')
  const [feeder, setFeeder] = useState('all')
  const [areaOffice, setAreaOffice] = useState('all')
  const [category, setCategory] = useState('all')
  const [priority, setPriority] = useState('all')
  const [status, setStatus] = useState('all')
  const [compare, setCompare] = useState(false)
  const { isOwner } = usePermissions()
  const { statusLabel, priorityLevels } = useStatusLabels()

  const { options, supervisorName, data, loading, refreshing, from, to, dateError } = useReportsData({
    rangeKey,
    customFrom,
    customTo,
    municipality,
    barangay,
    feeder,
    areaOffice,
    category,
    priority,
    status,
    compare,
  })

  const rates = useRatesData()
  const billingCheck = useBillingCheck()
  const operations = useOperationsData({
    from,
    to,
    enabled: tab === 'operations' && !dateError,
  })

  const linemanPg = usePagination(data?.linemen || [])

  useEffect(() => {
    linemanPg.setPage(1)
  }, [data])

  const filters = buildReportFilters({
    values: { municipality, barangay, feeder, areaOffice, category, priority, status },
    setters: {
      setMunicipality,
      setBarangay,
      setFeeder,
      setAreaOffice,
      setCategory,
      setPriority,
      setStatus,
    },
    options,
    priorityLevels,
    statusLabel,
  })

  // choice = { rangeKey, customFrom, customTo, compare } picked in the Export dialog
  async function handleExport(kind, choice) {
    if (!data || exporting) return
    setExporting(true)
    try {
      const period = resolvePeriod(choice.rangeKey, choice.customFrom, choice.customTo)
      const periodLabel = buildPeriodLabel({
        rangeKey: choice.rangeKey,
        customFrom: choice.customFrom,
        customTo: choice.customTo,
        from: period.from,
        to: period.to,
      })

      // Same period as the page: reuse the data. Different period: load it for the export.
      const samePeriod =
        choice.rangeKey === rangeKey &&
        choice.customFrom === customFrom &&
        choice.customTo === customTo &&
        choice.compare === (compare && rangeKey !== 'all')

      let reportData = data
      if (!samePeriod) {
        const supabase = createClient()
        const coopId = await getMyCooperativeId(supabase)
        if (!coopId) throw new Error('Unable to load your cooperative.')
        reportData = await loadReportData(supabase, coopId, {
          from: period.from,
          to: period.to,
          municipality,
          barangay,
          feeder,
          areaOffice,
          category,
          priority,
          status,
          compare: choice.compare,
        })
      }

      const logo = kind === 'pdf' ? await loadLogoImage(logoUrl) : null // { dataUrl, width, height } or null

      const meta = buildExportMeta({
        coopName,
        logo,
        supervisorName,
        isOwner,
        statusLabel,
        periodLabel,
        filters,
      })

      // Power rates, operations and (if it was run) billing join the file.
      // Operations are loaded fresh for the chosen period. A failure here never stops the export.
      const ratesData = rates.data?.hasData ? rates.data : null
      const ops = await loadOperationsData(createClient(), { from: period.from, to: period.to }).catch(() => null)
      const billing = isOwner && billingCheck.result?.mode === 'linked' ? billingCheck.result : null

      const extras = {
        rates: ratesData,
        operations: ops,
        peak: buildPeakTimes(reportData.tickets),
        satisfaction: buildSatisfaction(reportData.linemen),
        billing,
        billingStatus: !isOwner ? 'hidden' : billing ? 'included' : 'not_run',
      }

      const exportData = {
        ...reportData,
        findings: [
          ...(reportData.findings || []),
          ...buildRatesFindings(ratesData),
          ...buildOperationsFindings(ops, reportData),
          ...buildBillingFindings(billing),
        ],
        extras,
      }

      if (kind === 'pdf') {
        await exportReportToPdf(exportData, meta)
        toast.success('PDF report downloaded')
      } else {
        await exportReportToExcel(exportData, meta)
        toast.success('Excel report downloaded')
      }
    } catch (err) {
      toast.error(`Could not create the ${kind === 'pdf' ? 'PDF' : 'Excel'} file. Please try again.`)
    }
    setExporting(false)
  }

  if (loading) return <PageLoading />
  const summary = data?.summary
  const cmp = data?.comparison

  return (
    <div>
      <PageHeader
        title="Reports"
        actions={
          <ExportMenu
            onExport={setExportKind}
            disabled={!data || refreshing || exporting}
            exporting={exporting}
          />
        }
        description="Outage frequency, issue categories, locations, response and resolution times, recurring incidents, and lineman performance for the period and area you choose."
      />

      <ReportFilterBar
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
        refreshing={refreshing}
        customFrom={customFrom}
        onCustomFromChange={setCustomFrom}
        customTo={customTo}
        onCustomToChange={setCustomTo}
        compare={compare}
        onCompareChange={setCompare}
        filters={filters}
      />

      <Alert>{dateError}</Alert>

      {exportKind && (
        <ExportDialog
          kind={exportKind}
          initial={{ rangeKey, customFrom, customTo, compare: compare && rangeKey !== 'all' }}
          filters={filters}
          isOwner={isOwner}
          billing={billingCheck.result?.mode === 'linked' ? billingCheck.result : null}
          ratesText={
            rates.data?.hasData
              ? `${rates.data.months[0].label} to ${rates.data.months[rates.data.months.length - 1].label}, with ${rates.data.selectedLabel} used for the class comparison and charges. Taken from the Power Rates tab.`
              : ''
          }
          exporting={exporting}
          onConfirm={async (choice) => {
            await handleExport(exportKind, choice)
            setExportKind(null)
          }}
          onClose={() => setExportKind(null)}
        />
      )}

      {rangeKey === 'all' && (
        <Alert tone="info" className="mb-4">
          All time loads every report and can be slow for a large cooperative. Choose a shorter
          period if it takes too long. Comparison with a previous period is not available here.
        </Alert>
      )}

      {data?.truncated && (
        <p className="mb-4 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This period has more than 20,000 records, so the figures cover the most recent ones.
          Choose a shorter period for exact numbers.
        </p>
      )}

      {cmp && (
        <p className="mt-2 text-xs text-gray-400">
          Percentages compare with the previous period ({cmp.from} to {cmp.to}).
        </p>
      )}

      {data && (
        <>
          <div className="mt-4 mb-4">
            <SegmentedControl
              options={isOwner ? TABS : TABS.filter((t) => t.key !== 'billing')}
              value={tab}
              onChange={setTab}
            />
          </div>

          <div className={`space-y-4 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
            {tab === 'overview' && (
              <OverviewTab
                data={data}
                summary={summary}
                cmp={cmp}
                refreshing={refreshing}
                priorityLevels={priorityLevels}
                statusLabel={statusLabel}
              />
            )}

            {tab === 'locations' && <LocationsTab data={data} summary={summary} />}

            {tab === 'times' && (
              <TimesTab
                summary={summary}
                cmp={cmp}
                refreshing={refreshing}
                stageAverages={data.stageAverages}
              />
            )}

            {tab === 'linemen' && <LinemenTab linemen={data.linemen} pagination={linemanPg} />}

            {tab === 'rates' && <RatesTab rates={rates} />}

            {tab === 'operations' && <OperationsTab operations={operations} data={data} />}

            {tab === 'billing' && isOwner && <BillingTab check={billingCheck} />}
          </div>
        </>
      )}
    </div>
  )
}