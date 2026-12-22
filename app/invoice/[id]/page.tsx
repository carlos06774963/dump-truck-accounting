'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'

import { DEFAULT_BUSINESS } from '@/lib/settings'

const money = (n: number) => '$' + (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const usDate = (d?: string) => {
  if (!d) return '—'
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
}
const titleCase = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, (c) => c.toUpperCase())

function TruckMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 110" className={className} fill="currentColor" aria-hidden="true">
      <path d="M20 58 L118 18 L132 52 L40 78 Z" />
      <rect x="18" y="74" width="190" height="9" rx="2" />
      <path d="M150 74 V40 Q150 32 158 32 H190 Q198 32 202 40 L214 60 Q218 64 218 70 V74 Z" />
      <rect x="143" y="14" width="5" height="60" rx="2" />
      <circle cx="48" cy="88" r="14" /><circle cx="82" cy="88" r="14" /><circle cx="192" cy="88" r="14" />
    </svg>
  )
}

export default function PublicInvoicePage() {
  const { id } = useParams()
  const [bol, setBol] = useState<any>(null)
  const [error, setError] = useState(false)
  const [owner, setOwner] = useState(false)

  useEffect(() => {
    if (!id) return
    setOwner(new URLSearchParams(window.location.search).get('preview') === '1')
    fetch('/api/invoice/' + id + (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') ? '?preview=1' : ''))
      .then((r) => r.json())
      .then((data) => { if (data.error) setError(true); else setBol(data) })
      .catch(() => setError(true))
  }, [id])

  if (error) return <div className="min-h-screen flex items-center justify-center bg-gray-100"><p className="text-gray-500">Invoice not found.</p></div>
  if (!bol) return <div className="min-h-screen flex items-center justify-center bg-gray-100"><p className="text-gray-400">Loading…</p></div>

  const B = { ...DEFAULT_BUSINESS, ...(bol._business || {}) }
  const C = bol._customer || {}
  const net = (() => { const m = bol.notes?.match(/Net:\s*\$([0-9.]+)/); return m ? parseFloat(m[1]) : Number(bol.total_charges || 0) })()
  const material = bol.notes?.match(/Material:\s*([^|]+)/)?.[1]?.trim() || 'material'
  const cm = bol.notes?.match(/Commission:\s*([\d.]+)%\s*\(\$([0-9.]+)\)/)
  const commission = cm && parseFloat(cm[2]) > 0 ? { pct: cm[1], amount: parseFloat(cm[2]) } : null
  const rate = parseFloat(bol.rate) || 0
  const loads = parseFloat(bol.num_loads) || (rate > 0 && bol.total_charges ? Math.round(bol.total_charges / rate) : 1)
  const gross = Number(bol.total_charges) || loads * rate
  const paid = Number(bol._paid || 0)
  const due = Math.max(0, Math.round((net - paid) * 100) / 100)
  const isPaid = bol.status === 'paid' || (paid > 0 && due < 0.01)
  const jobSite = bol.point_of_origin || bol.shipper_address || ''
  const customerName = titleCase(C.name || bol.principal_carrier_name || 'Customer')

  return (
    <div className="min-h-screen bg-gray-200 sm:py-8 print:bg-white print:py-0">
      {/* Only the owner (opened from the app) sees this bar — customers never do */}
      {owner && (
        <div className="max-w-2xl mx-auto flex items-center gap-2 mb-3 print:hidden">
          <button onClick={() => (history.length > 1 ? history.back() : (location.href = '/bols/' + id))}
            className="bg-[#0e0e10] text-white font-semibold rounded-lg px-4 py-2.5 text-sm">‹ Volver a la app</button>
          <a href="/" className="text-sm text-gray-600 underline px-2">Dashboard</a>
          <span className="ml-auto text-xs text-gray-500">Así lo ve tu cliente</span>
        </div>
      )}
      <div className="max-w-2xl mx-auto bg-white sm:rounded-xl shadow-xl overflow-hidden print:shadow-none">

        {/* Header band */}
        <div className="bg-[#0e0e10] text-white px-6 py-6 sm:px-10 relative overflow-hidden">
          <TruckMark className="absolute -right-4 -bottom-3 w-48 text-white/[0.06]" />
          <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full border-2 border-[#e8392f] text-[#e8392f] flex items-center justify-center flex-shrink-0">
                <TruckMark className="w-8" />
              </span>
              <div>
                <p className="font-bold text-lg sm:text-xl tracking-[0.12em] uppercase leading-tight">{B.name}</p>
                <p className="text-[11px] text-gray-400 tracking-widest uppercase mt-0.5">Dump truck hauling</p>
              </div>
            </div>
            <div className="flex items-baseline gap-3 sm:block sm:text-right">
              <p className="text-2xl font-light tracking-[0.2em] text-[#e8392f]">INVOICE</p>
              {bol.bill_no && <p className="text-sm text-gray-300 sm:mt-0.5"># {String(bol.bill_no).replace(/^J(?=\d+$)/, '')}</p>}
            </div>
          </div>
          <div className="relative h-0.5 w-20 bg-[#e8392f] mt-4" />
        </div>

        <div className="px-6 py-6 sm:px-10 sm:py-8 text-sm text-gray-800">
          {/* From / Bill To — stacked on phone, side by side on computer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-1.5">From</p>
              <p className="font-semibold text-gray-900">{B.name}</p>
              <p className="text-gray-600">{B.address}</p>
              <p className="text-gray-600">{B.city}</p>
              <p className="text-gray-600">{B.phone}</p>
              <p className="text-gray-600 break-all">{B.email}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Bill to</p>
              <p className="font-semibold text-gray-900 text-base">{customerName}</p>
              {C.address && <p className="text-gray-600">{C.address}</p>}
              {C.city_state_zip && <p className="text-gray-600">{C.city_state_zip}</p>}
              {C.phone && <p className="text-gray-600">{C.phone}</p>}
              {C.email && <p className="text-gray-600 break-all">{C.email}</p>}
            </div>
          </div>

          {/* Meta strip */}
          <div className="grid grid-cols-3 rounded-lg bg-gray-50 border border-gray-100 mb-6 text-center">
            <div className="py-3 px-2"><p className="text-[10px] text-gray-400 uppercase tracking-widest">Date</p><p className="font-semibold text-gray-900 mt-0.5">{usDate(bol.date)}</p></div>
            <div className="py-3 px-2 border-x border-gray-100"><p className="text-[10px] text-gray-400 uppercase tracking-widest">Terms</p><p className="font-semibold text-gray-900 mt-0.5">Net 30</p></div>
            <div className="py-3 px-2"><p className="text-[10px] text-gray-400 uppercase tracking-widest">Truck</p><p className="font-semibold text-gray-900 mt-0.5">#{bol.truck_no || '1'}</p></div>
          </div>

          {/* Job site */}
          {jobSite && (
            <div className="mb-6">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-1">Job site</p>
              <p className="text-gray-800">{titleCase(jobSite)}</p>
            </div>
          )}

          {/* Line item */}
          <div className="border-t-2 border-gray-900 pt-3 mb-2 flex text-[11px] font-semibold text-gray-500 uppercase tracking-widest">
            <span className="flex-1">Description</span><span className="w-24 text-right">Amount</span>
          </div>
          <div className="flex items-start py-3 border-b border-gray-100">
            <div className="flex-1 pr-3">
              <p className="font-medium text-gray-900">Hauling — {material}</p>
              <p className="text-gray-500 text-xs mt-0.5">{loads} load{loads !== 1 ? 's' : ''} × {money(rate)} per load</p>
            </div>
            <p className="w-24 text-right font-medium text-gray-900">{money(gross)}</p>
          </div>
          {commission && (
            <div className="flex items-start py-3 border-b border-gray-100">
              <p className="flex-1 text-gray-600">Broker commission ({commission.pct}%)</p>
              <p className="w-24 text-right text-gray-600">−{money(commission.amount)}</p>
            </div>
          )}

          {/* Totals */}
          <div className="ml-auto w-full sm:w-64 mt-4 space-y-1.5">
            {(commission || paid > 0) && (
              <div className="flex justify-between text-gray-600"><span>Total</span><span>{money(net)}</span></div>
            )}
            {paid > 0 && (
              <div className="flex justify-between text-green-700"><span>Paid</span><span>−{money(paid)}</span></div>
            )}
            <div className="flex justify-between items-center bg-[#0e0e10] text-white rounded-lg px-4 py-3 mt-2">
              <span className="text-xs uppercase tracking-widest text-gray-300">{isPaid ? 'Paid in full' : 'Balance due'}</span>
              <span className="text-xl font-bold">{money(isPaid ? 0 : (paid > 0 ? due : net))}</span>
            </div>
          </div>

          {isPaid && (
            <div className="flex justify-center my-6">
              <div className="border-4 border-green-600 text-green-600 font-black text-3xl px-8 py-1 rounded rotate-[-8deg] tracking-[0.3em] opacity-80">PAID</div>
            </div>
          )}

          {/* Footer */}
          <div className="mt-10 pt-5 border-t border-gray-100 text-center">
            <p className="font-medium text-gray-700">Thank you for your business!</p>
            <p className="text-gray-500 text-xs mt-1">Questions about this invoice? Call {B.phone}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
