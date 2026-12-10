// Pure helpers for the Advisories page.

export function computeStatus(advisory) {
  const now = new Date()
  const start = new Date(`${advisory.date}T${advisory.start_time}`)
  if (now < start) return 'upcoming'
  if (!advisory.end_time) return 'active' // open-ended: active until an end time is entered
  const end = new Date(`${advisory.date}T${advisory.end_time}`)
  return now <= end ? 'active' : 'completed'
}

// Dropdown options built from the cooperative's active Service Areas
export function buildAreaOptions(serviceAreas) {
  const feederOptions = Array.from(
    new Set(serviceAreas.map((a) => a.feeder).filter(Boolean))
  ).sort()

  const municipalityOptions = Array.from(
    new Set(serviceAreas.map((a) => a.municipality).filter(Boolean))
  ).sort()

  const barangayOptions = Array.from(
    new Map(
      serviceAreas
        .filter((a) => a.barangay && a.municipality)
        .map((a) => [
          `${a.barangay}|${a.municipality}`,
          `${a.barangay} (${a.municipality})`,
        ])
    ).values()
  ).sort()

  return { feederOptions, municipalityOptions, barangayOptions }
}

export function countByStatus(visibleAdvisories) {
  return {
    all: visibleAdvisories.length,
    upcoming: visibleAdvisories.filter((a) => a.computedStatus === 'upcoming').length,
    active: visibleAdvisories.filter((a) => a.computedStatus === 'active').length,
    completed: visibleAdvisories.filter((a) => a.computedStatus === 'completed').length,
  }
}

export function buildMonthOptions(visibleAdvisories) {
  return Array.from(
    new Set(visibleAdvisories.map((advisory) => advisory.date?.slice(0, 7)).filter(Boolean))
  )
    .sort((a, b) => b.localeCompare(a))
    .map((month) => ({
      value: month,
      label: new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(
        new Date(`${month}-01T00:00:00`)
      ),
    }))
}

// f = { status, category, month, feeder, municipality, barangay, cooperativeScope }
// (each 'all' or a value). searchText = the search box text.
export function filterAdvisories(visibleAdvisories, f, searchText) {
  const term = searchText.trim().toLowerCase()

  return visibleAdvisories.filter((a) => {
    const statusMatch = f.status === 'all' || a.computedStatus === f.status
    const categoryMatch = f.category === 'all' || a.category === f.category
    const monthMatch = f.month === 'all' || a.date?.startsWith(f.month)
    const feederMatch =
      f.feeder === 'all' ||
      a.targets.some((t) => t.scope_type === 'feeder' && t.target_value === f.feeder)
    const municipalityMatch =
      f.municipality === 'all' ||
      a.targets.some(
        (t) => t.scope_type === 'municipality' && t.target_value === f.municipality
      )
    const barangayMatch =
      f.barangay === 'all' ||
      a.targets.some((t) => t.scope_type === 'barangay' && t.target_value === f.barangay)
    const cooperativeScopeMatch =
      f.cooperativeScope === 'all' ||
      a.targets.some((t) => t.scope_type === 'entire_cooperative')
    const searchMatch =
      !term ||
      [
        a.title,
        a.description,
        ...a.targets.map((t) =>
          t.scope_type === 'entire_cooperative' ? 'Entire Cooperative' : t.target_value
        ),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term)
    return (
      statusMatch &&
      categoryMatch &&
      monthMatch &&
      feederMatch &&
      municipalityMatch &&
      barangayMatch &&
      cooperativeScopeMatch &&
      searchMatch
    )
  })
}

// End time (HH:MM, Philippine time) to store when an open-ended advisory is marked restored.
export function computeRestoredEndTime(advisory, now = new Date()) {
  const phDate = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) // YYYY-MM-DD
  let endTime = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }) // HH:MM

  // The advisory has a single date, so a restoration on a later day closes it at end of its day
  if (phDate > advisory.date) endTime = '23:59'
  // Never store an end time at or before the start
  if (phDate === advisory.date && endTime <= advisory.start_time.slice(0, 5)) {
    endTime = advisory.start_time.slice(0, 5)
  }

  return endTime
}