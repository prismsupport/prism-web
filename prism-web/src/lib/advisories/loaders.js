import { getMyCooperativeId } from '@/lib/supabase/getCooperativeId'
import { computeStatus } from '@/lib/advisories/advisoryHelpers'

// Loads everything the Advisories page shows. Returns plain data, no React state.
// { failed: true, error } when the cooperative cannot be found; otherwise
// { cooperativeId, advisories, serviceAreas, error } where error may be ''.
export async function loadAdvisoriesData(supabase) {
  const coopId = await getMyCooperativeId(supabase)

  if (!coopId) {
    return { failed: true, error: 'Unable to load your cooperative.' }
  }

  const [{ data: advisoryData, error: advisoryError }, { data: serviceAreaData, error: serviceAreaError }] =
    await Promise.all([
      supabase
        .from('advisories')
        .select('*')
        .eq('cooperative_id', coopId)
        .order('date', { ascending: false }),
      supabase
        .from('service_areas')
        .select('feeder, municipality, barangay')
        .eq('cooperative_id', coopId)
        .is('archived_at', null),
    ])

  let error = ''
  if (advisoryError) error = advisoryError.message
  if (serviceAreaError) error = error || serviceAreaError.message

  const advisoryIds = (advisoryData || []).map((a) => a.advisory_id)
  let targets = []
  if (advisoryIds.length > 0) {
    const { data } = await supabase
      .from('advisory_target')
      .select('*')
      .in('advisory_id', advisoryIds)
    targets = data || []
  }

  // Resolve a temporary signed URL for each advisory's photo, if it has one
  const photoUrlMap = {}
  await Promise.all(
    (advisoryData || [])
      .filter((a) => a.photo_url)
      .map(async (a) => {
        const { data } = await supabase.storage
          .from('advisory-photos')
          .createSignedUrl(a.photo_url, 3600)
        if (data) photoUrlMap[a.advisory_id] = data.signedUrl
      })
  )

  const advisories = (advisoryData || []).map((a) => ({
    ...a,
    targets: targets.filter((t) => t.advisory_id === a.advisory_id),
    computedStatus: computeStatus(a),
    photoSignedUrl: photoUrlMap[a.advisory_id] || null,
  }))

  return {
    cooperativeId: coopId,
    advisories,
    serviceAreas: serviceAreaData || [],
    error,
  }
}