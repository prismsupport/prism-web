'use client'

import { useState } from 'react'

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

// Runs the billing checks only when asked, because they call the billing system live.
export function useBillingCheck() {
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const [testResult, setTestResult] = useState(null)
  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState('')

  async function run() {
    setRunning(true)
    setError('')
    try {
      setResult(await post({}))
    } catch (err) {
      setError(err.message || 'The billing check failed.')
    }
    setRunning(false)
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

  return { result, running, error, run, testResult, testing, testError, runTest }
}