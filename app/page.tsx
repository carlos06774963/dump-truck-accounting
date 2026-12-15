'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { Reminder, Truck, getReminders, getTrucks, daysUntil, nextDate, parseDay, saveSetting } from '@/lib/settings'
import { useConfirm } from '@/components/useConfirm'

function parseNet(bol: any) {
  const m = bol.notes?.match(/Net:\s*\$([0-9.]+)/)
  return m ? parseFloat(m[1]) : (bol.total_charges || 0)
}

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function dueText(days: number) {
  if (days < 0) return `Vencido ${-days} día${days === -1 ? '' : 's'}`
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  return `${days} días`
}

function dueColor(days: number | null) {
  if (days === null) return 'text-gray-400'
  if (days <= 7) return 'text-red-600'
  if (days <= 30) return 'text-yellow-600'
  return 'text-green-600'
}

export default function Dashboard() {
  const [ask, confirmDialog] = useConfirm()
  const [bols, setBols] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])
  const [expenses, setExpenses] = useState<any[]>([])
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      supabase.from('bills_of_lading').select('*').order('created_at', { ascending: false }),
      supabase.from('payments').select('bol_id,amount'),
      supabase.from('expenses').select('date,amount'),
      getReminders(),
      getTrucks(),
    ]).then(([{ data: b }, { data: p }, { data: e }, r, t]) => {
      setBols(b || [])
      setPayments(p || [])
      setExpenses(e || [])
      setReminders(r)
      setTrucks(t)
      setLoading(false)
    })
  }, [])

  async function markDone(r: Reminder) {
    const msg = r.repeat === 'none'
      ? `¿Marcar "${r.name}" como hecho? Se quita de la lista.`
      : `¿Marcar "${r.name}" como pagado? La próxima fecha será ${nextDate(r.date, r.repeat)}.`
    if (!(await ask(msg, { okText: r.repeat === 'none' ? 'Sí, hecho' : 'Sí, pagado' }))) return
    const list = r.repeat === 'none'
      ? reminders.filter((x) => x.id !== r.id)
      : reminders.map((x) => x.id === r.id ? { ...x, date: nextDate(x.date, x.repeat) } : x)
    const { error } = await saveSetting('reminders', list)
    if (error) { alert('No se pudo guardar: ' + error.message); return }
    setReminders(list)
  }

  // ── Numbers ──
  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const yr = String(now.getFullYear())
  const paidFor = (id: string) => payments.filter((p) => p.bol_id === id).reduce((s, p) => s + Number(p.amount || 0), 0)
  const unpaid = bols.filter((b) => b.status !== 'paid')
  const owed = unpaid.reduce((s, b) => s + Math.max(0, parseNet(b) - paidFor(b.id)), 0)
  const incomeMonth = bols.filter((b) => b.date?.startsWith(ym)).reduce((s, b) => s + parseNet(b), 0)
  const expMonth = expenses.filter((e) => e.date?.startsWith(ym)).reduce((s, e) => s + Number(e.amount || 0), 0)
  const incomeYear = bols.filter((b) => b.date?.startsWith(yr)).reduce((s, b) => s + parseNet(b), 0)
  const expYear = expenses.filter((e) => e.date?.startsWith(yr)).reduce((s, e) => s + Number(e.amount || 0), 0)
  const loadsMonth = bols.filter((b) => b.date?.startsWith(ym))
    .reduce((s, b) => s + (parseFloat(b.rate) > 0 && b.total_charges ? Math.round(b.total_charges / parseFloat(b.rate)) : 1), 0)
  const monthName = now.toLocaleString('es', { month: 'short' }).replace('.', '')

  // ── Reminders: dated ones first, soonest first ──
  const sortedReminders = [...reminders].sort((a, b) => {
    const da = parseDay(a.date)?.getTime() ?? Infinity
    const db = parseDay(b.date)?.getTime() ?? Infinity
    return da - db
  })
  const needsSetup = reminders.some((r) => !r.date) || trucks.some((t) => !t.mileage)

  if (loading) return <p className="text-center text-gray-400 py-10">Loading...</p>

  return (
    <div className="max-w-lg mx-auto">
      {confirmDialog}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Link href="/bols/new" className="bg-yellow-500 hover:bg-yellow-600 text-black font-semibold px-4 py-2 rounded">+ New Invoice</Link>
      </div>

      {/* Owed */}
      <Link href="/invoices" className="flex items-center justify-between bg-white rounded-2xl shadow-sm px-4 py-4 mb-4 hover:bg-gray-50">
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Te deben</p>
          <p className="text-2xl font-bold text-orange-600">{money(owed)}</p>
          <p className="text-xs text-gray-400">{unpaid.length} factura{unpaid.length === 1 ? '' : 's'} sin pagar</p>
        </div>
        <span className="text-gray-300 text-2xl">›</span>
      </Link>

      {/* This month / year */}
      <div className="grid grid-cols-3 gap-2 mb-2">
        <Card label={`Ingresos ${monthName}`} value={money(incomeMonth)} />
        <Card label={`Gastos ${monthName}`} value={money(expMonth)} color="text-red-600" />
        <Card label="Ganancia" value={money(incomeMonth - expMonth)} color={incomeMonth - expMonth >= 0 ? 'text-green-600' : 'text-red-600'} />
      </div>
      <div className="grid grid-cols-2 gap-2 mb-6">
        <Card label={`Loads en ${monthName}`} value={String(loadsMonth)} />
        <Card label={`Ganancia ${yr}`} value={money(incomeYear - expYear)} color={incomeYear - expYear >= 0 ? 'text-green-600' : 'text-red-600'} />
      </div>

      {/* Important dates */}
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h2 className="font-bold text-base">Fechas importantes</h2>
        <Link href="/settings" className="text-sm text-yellow-600 font-medium">Editar</Link>
      </div>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100 mb-6">
        {sortedReminders.map((r) => {
          const days = daysUntil(r.date)
          return (
            <div key={r.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                {/* Full name — wraps to a second line instead of being cut off */}
                <p className="font-semibold text-gray-900 leading-snug break-words">{r.name}</p>
                <p className="text-sm text-gray-400 mt-0.5">
                  {r.date ? parseDay(r.date)!.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha — ponla en Settings'}
                  {r.amount ? ` · ${r.amount.startsWith('$') ? r.amount : '$' + r.amount}` : ''}
                  {days !== null && <span className={`font-semibold ${dueColor(days)}`}> · {dueText(days)}</span>}
                </p>
              </div>
              {days !== null && days <= 30 && (
                <button onClick={() => markDone(r)} className="flex-shrink-0 text-xs font-semibold border border-green-600 text-green-700 rounded px-2 py-1">
                  ✓ {r.repeat === 'none' ? 'Hecho' : 'Pagado'}
                </button>
              )}
            </div>
          )
        })}
        {reminders.length === 0 && <p className="text-center text-gray-400 py-6 text-sm">Agrega fechas en Settings</p>}
      </div>

      {/* Oil changes */}
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h2 className="font-bold text-base">Cambio de aceite</h2>
        <Link href="/settings" className="text-sm text-yellow-600 font-medium">Actualizar millaje</Link>
      </div>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100 mb-6">
        {trucks.map((t) => {
          const since = t.mileage && t.oil_mileage ? t.mileage - t.oil_mileage : null
          const left = since !== null ? t.oil_interval - since : null
          const pct = since !== null && t.oil_interval ? Math.min(100, Math.max(0, (since / t.oil_interval) * 100)) : 0
          const color = left === null ? 'bg-gray-300' : left <= 0 ? 'bg-red-500' : left <= 1000 ? 'bg-yellow-500' : 'bg-green-500'
          return (
            <div key={t.id} className="px-4 py-3">
              <div className="flex justify-between items-baseline">
                <p className="font-semibold text-gray-900">{t.name}</p>
                <p className={`text-sm font-semibold ${left === null ? 'text-gray-400' : left <= 0 ? 'text-red-600' : left <= 1000 ? 'text-yellow-600' : 'text-green-600'}`}>
                  {left === null ? 'Falta millaje' : left <= 0 ? `¡Ya toca! (${(-left).toLocaleString()} mi pasado)` : `Faltan ${left.toLocaleString()} mi`}
                </p>
              </div>
              {since !== null && (
                <>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-2 overflow-hidden">
                    <div className={`${color} h-full rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Último cambio a {t.oil_mileage.toLocaleString()} mi · ahora {t.mileage.toLocaleString()} mi · cada {t.oil_interval.toLocaleString()} mi
                  </p>
                </>
              )}
            </div>
          )
        })}
      </div>

      {needsSetup && (
        <Link href="/settings" className="block text-center text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl px-4 py-3 mb-6">
          Faltan fechas o millaje — tócalo para llenarlos en Settings
        </Link>
      )}

      {/* Recent invoices */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden mb-8">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="font-semibold text-base">Recent Invoices</h2>
          <Link href="/invoices" className="text-sm text-yellow-600 font-medium">See all</Link>
        </div>
        {bols.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p className="text-3xl mb-2">📄</p>
            <p className="font-medium">No invoices yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {bols.slice(0, 5).map((b) => {
              const isPaid = b.status === 'paid'
              return (
                <Link key={b.id} href={`/bols/${b.id}`} className="flex items-center justify-between px-4 py-4 hover:bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{b.principal_carrier_name || '—'}</p>
                    <p className="text-sm text-gray-400">{b.date} · #{b.bill_no || '—'}</p>
                  </div>
                  <div className="flex items-center gap-3 ml-3 flex-shrink-0">
                    <p className="font-bold text-gray-900">{money(parseNet(b))}</p>
                    <span className={`text-xs font-semibold px-2 py-1 rounded ${isPaid ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {isPaid ? 'PAID' : (b.status === 'submitted' ? 'SENT' : 'DRAFT')}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function Card({ label, value, color = 'text-gray-900' }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-white rounded-xl shadow-sm p-3">
      <p className="text-[11px] text-gray-500 mb-1 truncate">{label}</p>
      <p className={`text-base font-bold ${color} truncate`}>{value}</p>
    </div>
  )
}
