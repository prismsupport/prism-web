'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'
import { computeRestoredEndTime } from '@/lib/advisories/advisoryHelpers'

// Archive, restore and "mark as restored" actions, with the state of their confirm dialogs.
// reload = reload() from useAdvisoriesData.
export function useAdvisoryActions(reload) {
  const [deletingAdvisory, setDeletingAdvisory] = useState(null)
  const [archiving, setArchiving] = useState(false)
  const [restoringAdvisory, setRestoringAdvisory] = useState(null)
  const [markingRestored, setMarkingRestored] = useState(false)

  // Archive = hide it, but keep the advisory (and its photo) in the database.
  async function handleArchiveConfirmed() {
    setArchiving(true)
    const supabase = createClient()

    const { data, error: archiveError } = await supabase
      .from('advisories')
      .update({ archived_at: new Date().toISOString() })
      .eq('advisory_id', deletingAdvisory.advisory_id)
      .select('advisory_id')

    setArchiving(false)
    if (archiveError || !data?.length) {
      toast.error(archiveError || "Couldn't archive this advisory.")
      return
    }

    toast.success('Advisory archived')
    setDeletingAdvisory(null)
    await reload()
  }

  async function handleRestore(advisory) {
    const supabase = createClient()

    const { error: restoreError } = await supabase
      .from('advisories')
      .update({ archived_at: null })
      .eq('advisory_id', advisory.advisory_id)

    if (restoreError) {
      toast.error(restoreError.message)
      return
    }

    toast.success('Advisory restored')
    await reload()
  }

  // Sets the end time of an open-ended (unscheduled) advisory to "now", Philippine time.
  async function handleMarkRestoredConfirmed() {
    setMarkingRestored(true)
    const endTime = computeRestoredEndTime(restoringAdvisory)

    const supabase = createClient()
    const { data, error: updateError } = await supabase
      .from('advisories')
      .update({ end_time: endTime })
      .eq('advisory_id', restoringAdvisory.advisory_id)
      .is('end_time', null) // guard: never overwrite an end time that was set meanwhile
      .select('advisory_id')

    setMarkingRestored(false)
    if (updateError || !data?.length) {
      toast.error(updateError || "Couldn't mark this advisory as restored. Refresh and try again.")
      return
    }

    toast.success('Marked as restored')
    setRestoringAdvisory(null)
    await reload()
  }

  return {
    deletingAdvisory,
    setDeletingAdvisory,
    archiving,
    handleArchiveConfirmed,
    handleRestore,
    restoringAdvisory,
    setRestoringAdvisory,
    markingRestored,
    handleMarkRestoredConfirmed,
  }
}