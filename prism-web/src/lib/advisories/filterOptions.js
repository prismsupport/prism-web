import { ADVISORY_CATEGORIES } from '@/lib/advisoryCategories'

// values:  { category, status, month, cooperativeScope, feeder, municipality, barangay }
// setters: { setCategory, setStatus, setMonth, setCooperativeScope, setFeeder, setMunicipality, setBarangay }
// options: { feederOptions, municipalityOptions, barangayOptions, monthOptions }
// resetPage: returns the table to page 1 whenever a filter changes
export function buildAdvisoryFilters({ values, setters, options, resetPage }) {
  const withReset = (setter) => (value) => {
    setter(value)
    resetPage()
  }

  return [
    {
      key: 'category',
      label: 'Category',
      value: values.category,
      onChange: withReset(setters.setCategory),
      options: [
        { value: 'all', label: 'All Categories' },
        ...ADVISORY_CATEGORIES,
      ],
    },
    {
      key: 'status',
      label: 'Status',
      value: values.status,
      onChange: withReset(setters.setStatus),
      options: [
        { value: 'all', label: 'All Statuses' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'active', label: 'Active' },
        { value: 'completed', label: 'Completed' },
      ],
    },
    {
      key: 'month',
      label: 'Month',
      value: values.month,
      onChange: withReset(setters.setMonth),
      options: [
        { value: 'all', label: 'All Months' },
        ...options.monthOptions,
      ],
    },
    {
      key: 'cooperative-scope',
      label: 'Target Scope',
      value: values.cooperativeScope,
      onChange: withReset(setters.setCooperativeScope),
      options: [
        { value: 'all', label: 'All Target Scopes' },
        { value: 'entire_cooperative', label: 'Entire Cooperative' },
      ],
    },
    {
      key: 'feeder',
      label: 'Feeder',
      value: values.feeder,
      onChange: withReset(setters.setFeeder),
      options: [
        { value: 'all', label: 'All Feeders' },
        ...options.feederOptions.map((feeder) => ({ value: feeder, label: feeder })),
      ],
    },
    {
      key: 'municipality',
      label: 'Municipality',
      value: values.municipality,
      onChange: withReset(setters.setMunicipality),
      options: [
        { value: 'all', label: 'All Municipalities' },
        ...options.municipalityOptions.map((municipality) => ({
          value: municipality,
          label: municipality,
        })),
      ],
    },
    {
      key: 'barangay',
      label: 'Barangay',
      value: values.barangay,
      onChange: withReset(setters.setBarangay),
      options: [
        { value: 'all', label: 'All Barangays' },
        ...options.barangayOptions.map((barangay) => ({ value: barangay, label: barangay })),
      ],
    },
  ]
}