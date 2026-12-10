export const COLUMNS = [
  'Advisory Title',
  { label: 'Category', className: 'text-center' },
  { label: 'Date', className: 'text-center whitespace-nowrap' },
  { label: 'Time', className: 'text-center whitespace-nowrap' },
  { label: 'Status', className: 'text-center' },
  { label: 'Affected Scope', className: 'text-center' },
  { label: 'Actions', className: 'text-center' },
]

export const STATUS_CARDS = [
  { key: 'all', label: 'All Advisories', color: 'text-blue-700' },
  { key: 'upcoming', label: 'Upcoming', color: 'text-amber-600' },
  { key: 'active', label: 'Active', color: 'text-green-600' },
  { key: 'completed', label: 'Completed', color: 'text-gray-900' },
]