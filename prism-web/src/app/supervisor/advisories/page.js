'use client'

import { useState } from 'react'
import usePagination from '@/lib/usePagination'
import PageHeader from '@/components/ui/PageHeader'
import Alert from '@/components/ui/Alert'
import DataTable from '@/components/ui/DataTable'
import Pagination from '@/components/ui/Pagination'
import EmptyState from '@/components/ui/EmptyState'
import AdvisoryRow from '@/components/advisories/AdvisoryRow'
import AdvisoryFormModal from '@/components/advisories/AdvisoryFormModal'
import AdvisoryStatCards from '@/components/advisories/AdvisoryStatCards'
import AdvisoryToolbar from '@/components/advisories/AdvisoryToolbar'
import AdvisoryConfirmDialogs from '@/components/advisories/AdvisoryConfirmDialogs'
import { COLUMNS } from '@/lib/advisories/constants'
import {
  buildAreaOptions,
  buildMonthOptions,
  countByStatus,
  filterAdvisories,
} from '@/lib/advisories/advisoryHelpers'
import { buildAdvisoryFilters } from '@/lib/advisories/filterOptions'
import { useAdvisoriesData } from '@/lib/advisories/useAdvisoriesData'
import { useAdvisoryActions } from '@/lib/advisories/useAdvisoryActions'

export default function AdvisoriesPage() {
  const { cooperativeId, advisories, serviceAreas, loading, error, reload } = useAdvisoriesData()

  const [categoryFilter, setCategoryFilter] = useState('all')
  const [feederFilter, setFeederFilter] = useState('all')
  const [municipalityFilter, setMunicipalityFilter] = useState('all')
  const [barangayFilter, setBarangayFilter] = useState('all')
  const [cooperativeScopeFilter, setCooperativeScopeFilter] = useState('all')
  const [monthFilter, setMonthFilter] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingAdvisory, setEditingAdvisory] = useState(null)
  const [showArchived, setShowArchived] = useState(false)

  const {
    deletingAdvisory,
    setDeletingAdvisory,
    archiving,
    handleArchiveConfirmed,
    handleRestore,
    restoringAdvisory,
    setRestoringAdvisory,
    markingRestored,
    handleMarkRestoredConfirmed,
  } = useAdvisoryActions(reload)

  // Normal view shows only active advisories, the archive view only archived ones
  const visibleAdvisories = advisories.filter((a) =>
    showArchived ? a.archived_at : !a.archived_at
  )

  const { feederOptions, municipalityOptions, barangayOptions } = buildAreaOptions(serviceAreas)

  const counts = countByStatus(visibleAdvisories)

  const monthOptions = buildMonthOptions(visibleAdvisories)

  const filtered = filterAdvisories(
    visibleAdvisories,
    {
      status: statusFilter,
      category: categoryFilter,
      month: monthFilter,
      feeder: feederFilter,
      municipality: municipalityFilter,
      barangay: barangayFilter,
      cooperativeScope: cooperativeScopeFilter,
    },
    searchText
  )

  const pg = usePagination(filtered)

  const filters = buildAdvisoryFilters({
    values: {
      category: categoryFilter,
      status: statusFilter,
      month: monthFilter,
      cooperativeScope: cooperativeScopeFilter,
      feeder: feederFilter,
      municipality: municipalityFilter,
      barangay: barangayFilter,
    },
    setters: {
      setCategory: setCategoryFilter,
      setStatus: setStatusFilter,
      setMonth: setMonthFilter,
      setCooperativeScope: setCooperativeScopeFilter,
      setFeeder: setFeederFilter,
      setMunicipality: setMunicipalityFilter,
      setBarangay: setBarangayFilter,
    },
    options: { feederOptions, municipalityOptions, barangayOptions, monthOptions },
    resetPage: () => pg.setPage(1),
  })

  function handleToggleArchived() {
    setShowArchived(!showArchived)
    setCategoryFilter('all')
    setStatusFilter('all')
    setMonthFilter('all')
    setFeederFilter('all')
    setMunicipalityFilter('all')
    setBarangayFilter('all')
    setCooperativeScopeFilter('all')
    setSearchText('')
    pg.setPage(1)
  }

  return (
    <div>
      <PageHeader
        title={showArchived ? 'Archived Advisories' : 'Advisories Management'}
        description={
          showArchived
            ? 'Archived advisories are hidden from consumers. Restore one to make it active again.'
            : 'Publish notices for your consumers: power interruptions, rates, collection schedules, programs, and announcements.'
        }
      />

      <AdvisoryStatCards
        counts={counts}
        statusFilter={statusFilter}
        onFilterChange={(key) => {
          setStatusFilter(key)
          pg.setPage(1)
        }}
      />

      <AdvisoryToolbar
        searchText={searchText}
        onSearchChange={(v) => {
          setSearchText(v)
          pg.setPage(1)
        }}
        filters={filters}
        showArchived={showArchived}
        onToggleArchived={handleToggleArchived}
        onCreate={() => setShowCreateModal(true)}
      />

      <Alert>{error}</Alert>

      <DataTable
        columns={COLUMNS}
        loading={loading}
        loadingRow={null}
        isEmpty={filtered.length === 0}
        empty={
          <EmptyState
            title={showArchived ? 'No archived advisories' : 'No advisories match this view'}
            description={
              showArchived
                ? 'Advisories you archive will show up here.'
                : 'Try a different filter, or create a new advisory.'
            }
          />
        }
        footer={!loading && <Pagination {...pg.paginationProps} />}
      >
        {pg.pageItems.map((a) => (
          <AdvisoryRow
            key={a.advisory_id}
            advisory={a}
            archived={showArchived}
            onEdit={setEditingAdvisory}
            onDelete={setDeletingAdvisory}
            onRestore={handleRestore}
            onMarkRestored={setRestoringAdvisory}
          />
        ))}
      </DataTable>

      {(showCreateModal || editingAdvisory) && (
        <AdvisoryFormModal
          cooperativeId={cooperativeId}
          advisory={editingAdvisory}
          onClose={() => {
            setShowCreateModal(false)
            setEditingAdvisory(null)
          }}
          onSaved={() => {
            setShowCreateModal(false)
            setEditingAdvisory(null)
            reload()
          }}
        />
      )}

      <AdvisoryConfirmDialogs
        deletingAdvisory={deletingAdvisory}
        archiving={archiving}
        onConfirmArchive={handleArchiveConfirmed}
        onCancelArchive={() => setDeletingAdvisory(null)}
        restoringAdvisory={restoringAdvisory}
        markingRestored={markingRestored}
        onConfirmRestored={handleMarkRestoredConfirmed}
        onCancelRestored={() => setRestoringAdvisory(null)}
      />
    </div>
  )
}