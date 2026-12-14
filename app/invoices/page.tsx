'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

function getAgeDays(dateStr: string) {
  if (!dateStr) return 0
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000)
}

function parseNet(bol: any) {
  const m = bol.notes?.match(/Net:\s*\$([0-9.]+)/)
  return m ? parseFloat(m[1]) : (bol.total_charges || 0)
}

function statusLabel(bol: any, paidSoFar: number) {
  if (bol.status === 'paid') return { text: 'PAID', color: 'bg-green-100 text-green-700' }
  if (paidSoFar > 0) return { text: 'PARTIAL', color: 'bg-orange-100 text-orange-700' }
  if (bol.viewed_at) return { text: 'VIEWED', color: 'bg-blue-100 text-blue-700' }
  if (bol.status === 'submitted') return { text: 'SENT', color: 'bg-gray-100 text-gray-500' }
  return { text: 'DRAFT', color: 'bg-gray-100 text-gray-500' }
}

// ── Invoice list ───────────────────────────────────────────────────────────────
function groupByMonth(bols: any[]) {
  const groups: Record<string, any[]> = {}
  bols.forEach((b) => {
    const key = b.date ? b.date.slice(0, 7) : 'Unknown'
    if (!groups[key]) groups[key] = []
    groups[key].push(b)
  })
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
}

function monthLabel(key: string) {
  if (key === 'Unknown') return 'Unknown'
  const [y, m] = key.split('-')
  return new Date(parseInt(y), parseInt(m) - 1).toLocaleString('default', { month: 'long', year: 'numeric' })
}

export default function InvoicesPage() {
  const [bols, setBols] = useState<any[]>([])
  const [allPayments, setAllPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'active' | 'paid'>('active')
  const [search, setSearch] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from('bills_of_lading').select('*').order('date', { ascending: false }),
      supabase.from('payments').select('*'),
    ])
    setBols(b || [])
    setAllPayments(p || [])
    setLoading(false)
  }

  function paymentsFor(id: string) { return allPayments.filter((p) => p.bol_id === id) }

  const filtered = bols.filter((b) => {
    const isActive = b.status !== 'paid'
    if (tab === 'active' && !isActive) return false
    if (tab === 'paid' && isActive) return false
    if (search) {
      const q = search.toLowerCase()
      return (b.principal_carrier_name || '').toLowerCase().includes(q) ||
        (b.bill_no || '').toLowerCase().includes(q)
    }
    return true
  })

  const groups = groupByMonth(filtered)

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">Loading...</div>

  return (
    <div className="max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Invoices</h1>
        <a href="/bols/new" className="w-9 h-9 bg-gray-900 text-white rounded-full flex items-center justify-center text-xl font-bold hover:bg-gray-700">+</a>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
        <input className="w-full bg-gray-100 rounded-xl pl-9 pr-4 py-3 text-sm outline-none"
          placeholder="Search all invoices" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {/* Active / Paid tabs */}
      <div className="flex bg-gray-100 rounded-xl p-1 mb-6">
        {(['active', 'paid'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all capitalize ${tab === t ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>
            {t === 'active' ? 'Active' : 'Paid'}
          </button>
        ))}
      </div>

      {/* Groups */}
      {groups.length === 0 && (
        <div className="text-center py-20 text-gray-400">
          <p className="text-4xl mb-3">📄</p>
          <p className="font-medium">{tab === 'active' ? 'No active invoices' : 'No paid invoices yet'}</p>
        </div>
      )}

      {groups.map(([key, items]) => {
        const groupTotal = items.reduce((s, b) => {
          const p = paymentsFor(b.id).reduce((a: number, x: any) => a + Number(x.amount || 0), 0)
          return s + (tab === 'active' ? Math.max(0, parseNet(b) - p) : parseNet(b))
        }, 0)

        return (
          <div key={key} className="mb-6">
            <div className="flex justify-between items-baseline mb-2 px-1">
              <span className="font-bold text-base">{monthLabel(key)}</span>
              <span className="font-bold text-base">${groupTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100">
              {items.map((b) => {
                const pmts = paymentsFor(b.id)
                const paidSoFar = pmts.reduce((s: number, p: any) => s + Number(p.amount || 0), 0)
                const net = parseNet(b)
                const status = statusLabel(b, paidSoFar)
                const days = getAgeDays(b.date)

                return (
                  <div key={b.id}
                    className="flex items-center justify-between px-4 py-4 cursor-pointer hover:bg-gray-50 active:bg-gray-100"
                    onClick={() => { window.location.href = '/bols/' + b.id }}>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-900 truncate">{b.principal_carrier_name || 'No Carrier'}</p>
                      <p className="text-sm text-gray-400 mt-0.5">
                        {b.date} · #{b.bill_no || '—'}
                        {tab === 'active' && days > 30 && (
                          <span className={`ml-2 text-xs font-medium ${days > 60 ? 'text-red-500' : 'text-yellow-500'}`}>
                            {days > 60 ? '⚠ Overdue' : `${days}d`}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 ml-3 flex-shrink-0">
                      <div className="text-right">
                        <p className="font-bold text-gray-900">${net.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                        {paidSoFar > 0 && b.status !== 'paid' && (
                          <p className="text-xs text-orange-500">Due ${Math.max(0, net - paidSoFar).toFixed(2)}</p>
                        )}
                      </div>
                      <span className={`text-xs font-semibold px-2 py-1 rounded whitespace-nowrap ${status.color}`}>
                        {status.text}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

    </div>
  )
}
