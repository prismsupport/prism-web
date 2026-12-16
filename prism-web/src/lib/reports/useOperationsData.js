'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadOperationsData } from '@/lib/reports/loadOperations'

// Loads the Operations tab only while that tab is open (enabled = true),
// and again when the period changes. from / to = 'YYYY-MM-DD' or null.
export function useOperationsData({ from, to, enabled }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const latestLoad = useRef(0)

  useEffect(() => {
    if (!enabled) return
    const loadId = ++latestLoad.current
    setLoading(true)
    setError('')

    loadOperationsData(createClient(), { from, to })
      .then((result) => {
        if (loadId !== latestLoad.current) return
        setData(result)
      })
      .catch((err) => {
        if (loadId !== latestLoad.current) return
        setError(err?.message || 'Unable to load the operational summaries.')
      })
      .finally(() => {
        if (loadId !== latestLoad.current) return
        setLoading(false)
      })
  }, [enabled, from, to])

  return { data, loading, error }
}