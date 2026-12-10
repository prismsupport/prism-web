'use client'

import { useState } from 'react'
import Card from '@/components/ui/Card'
import RateDelta from '@/components/billing/RateDelta'
import { INPUT, toNum } from '@/lib/billing/powerRates'

export default function RateClassCard({
  cls,
  formClass,
  total,
  previousRate,
  setTotal,
  setComponent,
  addComponent,
  removeComponent,
}) {
  const [open, setOpen] = useState(false)

  const filled = formClass.components.filter(
    (x) => x.label.trim() && toNum(x.amount) != null
  )
  const hasComponents = filled.length > 0
  const count = formClass.components.length

  return (
    <Card>
      <div className="mb-4">
        <h3 className="text-base font-bold text-gray-900">{cls.label}</h3>
        <p className="text-xs text-gray-400">{cls.hint}</p>
      </div>

      {/* Breakdown (collapsible) */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="group flex w-full items-center justify-between rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-blue-200 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <span>
            <span className="block text-xs font-bold uppercase tracking-wide text-gray-500 group-hover:text-blue-700">
              Breakdown <span className="font-normal normal-case text-gray-400">(optional)</span>
            </span>
            <span className="block text-xs text-gray-400">
              {count === 0
                ? 'No charges added'
                : `${count} charge${count === 1 ? '' : 's'}${hasComponents ? ' · used for total' : ''}`}
            </span>
          </span>
          <span className="text-xs font-semibold text-gray-700 group-hover:text-blue-700">
            {open ? 'Hide ▲' : 'Show ▾'}
          </span>
        </button>

        {open && (
          <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">
            <p className="text-xs text-gray-400">
              Add individual charges to calculate the total rate.
            </p>

            {formClass.components.map((x, i) => (
              <div
                key={i}
                className="space-y-2 rounded-lg border border-gray-100 bg-gray-50 p-2"
              >
                <input
                  value={x.label}
                  maxLength={60}
                  onChange={(e) => setComponent(cls.key, i, { label: e.target.value })}
                  placeholder="Charge name (e.g. Generation)"
                  className={INPUT}
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    value={x.amount}
                    onChange={(e) => setComponent(cls.key, i, { amount: e.target.value })}
                    placeholder="0.0000"
                    className={`${INPUT} min-w-0 flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => removeComponent(cls.key, i)}
                    className="shrink-0 rounded-lg px-2 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => addComponent(cls.key)}
              className="text-sm font-medium text-blue-700 hover:text-blue-800"
            >
              + Add charge
            </button>
          </div>
        )}
      </div>

      {/* Total Rate */}
      <div className="border-t border-gray-100 pt-4">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">
            Total {hasComponents ? '(sum of breakdown)' : 'per kWh'}
          </span>
          <input
            type="number"
            step="0.0001"
            min="0"
            disabled={hasComponents}
            value={hasComponents ? total ?? '' : formClass.total}
            onChange={(e) => setTotal(cls.key, e.target.value)}
            placeholder="0.0000"
            className={`${INPUT} disabled:opacity-70`}
          />
        </label>
        <div className="mt-3">
          <RateDelta
            current={total}
            previous={previousRate ? Number(previousRate.total_rate) : null}
          />
        </div>
      </div>
    </Card>
  )
}