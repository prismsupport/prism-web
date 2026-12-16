'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadRatesData } from '@/lib/reports/loadRates'

export function useRatesData() {
  const [months, setMonths] = useState(12)
  const [month, setMonth] = useState(null)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const latestLoad = useRef(0)

  useEffect(() => {
    const loadId = ++latestLoad.current
    setLoading(true)
    setError('')

    loadRatesData(createClient(), { months, month })
      .then((result) => {
        if (loadId !== latestLoad.current) return
        setData(result)
      })
      .catch((err) => {
        if (loadId !== latestLoad.current) return
        setError(err?.message || 'Unable to load the power rates.')
      })
      .finally(() => {
        if (loadId !== latestLoad.current) return
        setLoading(false)
      })
  }, [months, month])

  return { data, loading, error, months, setMonths, month, setMonth }
}