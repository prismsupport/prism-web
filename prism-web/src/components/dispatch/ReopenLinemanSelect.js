'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadShiftInfo, shiftBadge, isOffDuty } from '@/lib/lineman/shiftInfo'
import { formatLastSeen } from '@/lib/lineman/duty'
import Avatar from '@/components/ui/Avatar'
import Badge from '@/components/ui/Badge'

// "Assign to" choice for a job that goes back to a lineman (reopen, QA rejection,
// approved consumer request). Defaults to the original lineman.
// value / onChange hold the chosen lineman id.
// reportId (optional): adds match score, distance, ETA and workload from the
// dispatch recommendation function. Without it, the list shows names and shifts only.

function etaMinutes(distanceMeters) {
  if (distanceMeters == null) return null
  return Math.round((distanceMeters / 1000 / 30) * 60)
}

function stateOf(rec) {
  if (!rec) return null
  if (rec.is_available) {
    return rec.active_jobs === 0
      ? { text: 'Available now', cls: 'text-green-600' }
      : { text: 'On duty', cls: 'text-blue-600' }
  }
  if (rec.availability_reason === 'no_signal') return { text: 'No signal', cls: 'text-amber-600' }
  return { text: 'Off schedule', cls: 'text-gray-400' }
}

export default function ReopenLinemanSelect({
  originalLinemanId,
  value,
  onChange,
  reportId,
  className = '',
}) {
  const [linemen, setLinemen] = useState([])
  const [info, setInfo] = useState({})
  const [recs, setRecs] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const supabase = createClient()
      const [usersRes, shifts, recRes] = await Promise.all([
        supabase
          .from('users')
          .select('id, first_name, last_name, phone_number')
          .eq('user_type', 'lineman')
          .eq('is_active', true)
          .order('first_name', { ascending: true }),
        loadShiftInfo(supabase),
        reportId
          ? supabase.rpc('get_lineman_recommendations', { p_report_id: reportId })
          : Promise.resolve({ data: null }),
      ])
      if (cancelled) return
      const map = {}
      ;(recRes.data || []).forEach((r) => {
        map[r.lineman_id] = r
      })
      setLinemen(usersRes.data || [])
      setInfo(shifts)
      setRecs(map)
      setLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [reportId])

  useEffect(() => {
    if (!value && originalLinemanId) onChange(originalLinemanId)
  }, [value, originalLinemanId])

  const current = value || originalLinemanId
  const originalOff = isOffDuty(info[originalLinemanId])
  const chosenOff = current !== originalLinemanId && isOffDuty(info[current])
  const hasRecs = Object.keys(recs).length > 0

  // Original lineman first, then by match score (when known), then name
  const sorted = [...linemen].sort(
    (a, b) =>
      (b.id === originalLinemanId) - (a.id === originalLinemanId) ||
      (recs[b.id]?.total_score ?? -1) - (recs[a.id]?.total_score ?? -1) ||
      a.first_name.localeCompare(b.first_name)
  )
  const bestId = hasRecs
    ? sorted.find((l) => recs[l.id]?.is_available)?.id
    : null

  return (
    <div className={className}>
      <div className="mb-1 flex items-center justify-between">
        <label className="block text-xs font-bold tracking-wide text-gray-600">ASSIGN TO</label>
        {!loading && (
          <span className="text-xs text-gray-400">
            {sorted.length} {sorted.length === 1 ? 'lineman' : 'linemen'}
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-gray-400">
        The original lineman is selected by default. Choose someone else if needed.
      </p>

      {loading && <p className="text-sm text-gray-500">Loading linemen…</p>}
      {!loading && sorted.length === 0 && (
        <p className="text-sm text-gray-500">No active lineman accounts found.</p>
      )}

      <div role="radiogroup" aria-label="Assign to" className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
        {sorted.map((l) => {
          const rec = recs[l.id]
          const badge = shiftBadge(info[l.id])
          const state = stateOf(rec)
          const minutes = etaMinutes(rec?.distance_meters)
          const isSelected = l.id === current
          const name = `${l.first_name} ${l.last_name}`

          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(l.id)}
              className={`w-full rounded-lg border-2 p-3.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                isSelected ? 'border-blue-600 bg-blue-50/40' : 'border-gray-200 hover:border-gray-300'
              } ${rec && !rec.is_available ? 'bg-gray-50' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={name} size={36} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{name}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {l.id === originalLinemanId && (
                        <Badge size="xs" tone="amberStrong">ORIGINAL LINEMAN</Badge>
                      )}
                      {l.id === bestId && <Badge size="xs" tone="blueStrong">BEST MATCH</Badge>}
                      {rec?.office_match === 'match' && (
                        <Badge size="xs" tone="greenStrong">COVERS THIS AREA</Badge>
                      )}
                      {rec?.on_call && <Badge size="xs" tone="amberStrong">ON-CALL</Badge>}
                      {badge && (
                        <Badge size="xs" tone="grayStrong">
                          {String(badge.text).toUpperCase()}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {rec && (
                    <span
                      className={`text-lg font-bold ${
                        rec.is_available ? 'text-blue-700' : 'text-gray-400'
                      }`}
                    >
                      {rec.total_score}%
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      isSelected ? 'border-blue-600' : 'border-gray-300'
                    }`}
                  >
                    {isSelected && <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />}
                  </span>
                </div>
              </div>

              {rec ? (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-500">
                    <p>
                      📍{' '}
                      {rec.distance_meters != null
                        ? `${(rec.distance_meters / 1000).toFixed(1)} km away`
                        : 'Location unknown'}
                    </p>
                    <p className="text-right">
                      ✓ {rec.active_jobs} active {rec.active_jobs === 1 ? 'task' : 'tasks'}
                    </p>
                    <p>🕐 {minutes != null ? `ETA ${minutes} mins` : 'ETA unavailable'}</p>
                    {state && <p className={`text-right font-medium ${state.cls}`}>● {state.text}</p>}
                  </div>
                  <p className="mt-2 text-[10px] text-gray-400">
                    {rec.availability_reason === 'no_signal' &&
                      `${formatLastSeen(rec.location_updated_at)} · `}
                    Availability {rec.availability_score} · Office {rec.office_score} · Proximity{' '}
                    {rec.proximity_score} · Workload {rec.workload_score}
                    {!rec.has_schedule && ' · No schedule set'}
                  </p>
                </>
              ) : (
                l.phone_number && (
                  <p className="mt-2 text-xs text-gray-500">📞 {l.phone_number}</p>
                )
              )}
            </button>
          )
        })}
      </div>

      {originalOff && current === originalLinemanId && (
        <p className="mt-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          The original lineman is off schedule. Choose another lineman if this should be handled now.
        </p>
      )}
      {chosenOff && (
        <p className="mt-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          This lineman is also off schedule. You can still assign them for an emergency.
        </p>
      )}
    </div>
  )
}