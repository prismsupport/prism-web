import StatCard, { StatCardGrid } from '@/components/ui/StatCard'
import { STATUS_CARDS } from '@/lib/advisories/constants'

// Clickable All / Upcoming / Active / Completed cards. Display only: the page owns the data.
export default function AdvisoryStatCards({ counts, statusFilter, onFilterChange }) {
  return (
    <StatCardGrid>
      {STATUS_CARDS.map((c) => (
        <StatCard
          key={c.key}
          label={c.label}
          value={counts[c.key]}
          color={c.color}
          active={statusFilter === c.key}
          onClick={() => onFilterChange(c.key)}
        />
      ))}
    </StatCardGrid>
  )
}