'use client'

import { useRef, useState } from 'react'

async function post(body) {
  const res = await fetch('/api/supervisor/billing/discrepancies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'The billing check failed.')
  if (json.ok === false) throw new Error(json.message || 'The billing check failed.')
  return json
}

const SUM_KEYS = [
  'checked',
  'notFound',
  'nameDiffers',
  'locationDiffers',
  'duplicates',
  'lookupFailed',
  'ratesWithin',
  'ratesAbove',
  'ratesBelow',
  'ratesNoPublished',
  'ratesNoUsage',
]

// Adds one batch to the results so far
function merge(previous, batch) {
  if (!previous) return { ...batch, partial: false }
  const totals = { ...previous.totals, linked: batch.totals.linked }
  SUM_KEYS.forEach((key) => {
    totals[key] = (previous.totals[key] || 0) + (batch.totals[key] || 0)
  })
  return {
    ...previous,
    totals,
    flagged: [...previous.flagged, ...batch.flagged],
  }
}

// Runs the billing checks only when asked, because they call the billing system live.
// The linked accounts are checked in batches until all are done (or Stop is pressed).
export function useBillingCheck() {
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null) // { checked, total }
  const [error, setError] = useState('')
  const stopRef = useRef(false)

  const [testResult, setTestResult] = useState(null)
  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState('')

  async function run() {
    setRunning(true)
    setError('')
    setProgress(null)
    stopRef.current = false

    let merged = null
    let offset = 0
    let unfinished = false

    try {
      for (let round = 0; round < 500; round++) {
        const batch = await post({ offset })
        merged = merge(merged, batch)
        setResult(merged)
        setProgress({ checked: merged.totals.checked, total: merged.totals.linked })

        if (batch.nextOffset == null) break // every account has been checked
        if (batch.nextOffset <= offset) {
          unfinished = true // the billing system was too slow to make progress
          break
        }
        if (stopRef.current) {
          unfinished = true
          break
        }
        offset = batch.nextOffset
      }
    } catch (err) {
      setError(err.message || 'The billing check failed.')
      unfinished = true
    }

    if (merged) setResult({ ...merged, partial: unfinished })
    setProgress(null)
    setRunning(false)
  }

  function stop() {
    stopRef.current = true
  }

  async function runTest(accountNumber) {
    setTesting(true)
    setTestError('')
    setTestResult(null)
    try {
      setTestResult(await post({ accountNumber }))
    } catch (err) {
      setTestError(err.message || 'The test failed.')
    }
    setTesting(false)
  }

  return { result, running, progress, error, run, stop, testResult, testing, testError, runTest }
}