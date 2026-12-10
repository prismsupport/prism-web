'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadAdvisoriesData } from '@/lib/advisories/loaders'

// Owns the Advisories page data. reload() is the old loadAdvisories().
export function useAdvisoriesData() {
  const [cooperativeId, setCooperativeId] = useState(null)
  const [advisories, setAdvisories] = useState([])
  const [serviceAreas, setServiceAreas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')

    const result = await loadAdvisoriesData(createClient())

    if (result.failed) {
      setError(result.error)
      setLoading(false)
      return
    }

    setCooperativeId(result.cooperativeId)
    if (result.error) setError(result.error)
    setServiceAreas(result.serviceAreas)
    setAdvisories(result.advisories)
    setLoading(false)
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { cooperativeId, advisories, serviceAreas, loading, error, reload }
}