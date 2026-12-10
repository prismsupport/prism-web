import { FilterBar } from '@/components/ui/FilterBar'
import { FilterMenu, FilterChips } from '@/components/ui/FilterMenu'
import Button, { ButtonLink } from '@/components/ui/Button'
import SearchInput from '@/components/ui/SearchInput'
import ArchiveIcon from '@/components/ui/icons/ArchiveIcon'

// Search, filters, archive toggle, Manage Service Areas and Create buttons of the Advisories page.
export default function AdvisoryToolbar({
  searchText,
  onSearchChange,
  filters,
  showArchived,
  onToggleArchived,
  onCreate,
}) {
  return (
    <FilterBar className="flex flex-wrap items-center gap-3">
      <SearchInput
        className="flex-1 min-w-[200px]"
        value={searchText}
        onChange={onSearchChange}
        placeholder="Search advisory title, description, or target scope…"
      />
      <FilterMenu filters={filters} />
      <Button
        variant="plain"
        dim={false}
        className="inline-flex items-center gap-2 whitespace-nowrap"
        onClick={onToggleArchived}
      >
        <ArchiveIcon />
        {showArchived ? 'Back to Advisories' : 'View Archive'}
      </Button>
      <ButtonLink
        href="/supervisor/service-areas"
        variant="plain"
        dim={false}
        className="inline-flex items-center gap-2 whitespace-nowrap"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="M3 21h18" />
          <path d="M5 21V5l7-3 7 3v16" />
          <path d="M9 9h1" />
          <path d="M14 9h1" />
          <path d="M9 13h1" />
          <path d="M14 13h1" />
          <path d="M9 21v-4h6v4" />
        </svg>
        Manage Service Areas
      </ButtonLink>
      {!showArchived && (
        <Button
          dim={false}
          className="whitespace-nowrap"
          onClick={onCreate}
        >
          + Create New Advisory
        </Button>
      )}
      <FilterChips filters={filters} />
    </FilterBar>
  )
}