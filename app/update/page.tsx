'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { getBusiness, getMaterials, getTrucks, nextInvoiceNo, saveSetting, toDay, Truck } from '@/lib/settings'

const EXPENSE_CATEGORIES = ['Dompes', 'Fuel', 'Materials', 'Parts', 'Mechanic', 'Maintenance', 'Tires', 'Insurance', 'Registration', 'Tolls', 'Wash', 'Permits', 'Other']
const catLabel = (c: string) => (c === 'Fuel' ? 'Diesel' : c)
const METHODS: [string, string][] = [['cash', 'Cash'], ['check', 'Check'], ['bank_transfer', 'Transfer'], ['credit', 'Credit']]
const money = (n: number) => '$' + (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const netOf = (b: any) => { const m = b.notes?.match(/Net:\s*\$([0-9.]+)/); return m ? parseFloat(m[1]) : Number(b.total_charges || 0) }
const field = (b: any, re: RegExp) => b.notes?.match(re)?.[1]?.trim() || ''

type Inv = { customer: string; is_new_customer: boolean; loads: number; material: string; rate: number; address: string; date: string; ticket_no: string; commission_pct: number; assumed: string[] }
type Exp = { category: string; amount: number; description: string; truck: string; date: string }
type Pay = { customer: string; amount: number; method: string; reference: string; date: string }
type Mil = { truck: string; miles: number }
type Parsed = { invoices: Inv[]; expenses: Exp[]; payments: Pay[]; mileage: Mil[]; not_understood: string }

export default function UpdatePage() {
  const today = toDay(new Date())
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [p, setP] = useState<Parsed | null>(null)
  const [savedDay, setSavedDay] = useState<string | null>(null)

  const [customers, setCustomers] = useState<any[]>([])
  const [bols, setBols] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [materials, setMaterials] = useState<string[]>([])
  const [business, setBusiness] = useState('Precision Care')

  async function load() {
    const [c, b, pay, t, m, biz] = await Promise.all([
      supabase.from('customers').select('name').order('name'),
      supabase.from('bills_of_lading').select('id,bill_no,date,principal_carrier_name,point_of_origin,shipper_address,rate,total_charges,notes,status').order('date'),
      supabase.from('payments').select('bol_id,amount,payment_date,method,notes'),
      getTrucks(), getMaterials(), getBusiness(),
    ])
    setCustomers(c.data || []); setBols(b.data || []); setPayments(pay.data || [])
    setTrucks(t); setMaterials(m); setBusiness(biz.name)
  }
  useEffect(() => { load() }, [])

  const norm = (s: string) => (s || '').trim().toLowerCase()

  // Last job details per customer, so "3 viajes para Hafco" can reuse the usual rate / address
  const customerContext = useMemo(() => {
    const last: Record<string, any> = {}
    for (const b of bols) last[norm(b.principal_carrier_name)] = b
    return customers.map((c) => {
      const b = last[norm(c.name)]
      if (!b) return `${c.name.trim()} | | | |`
      return `${c.name.trim()} | ${b.point_of_origin || b.shipper_address || ''} | ${b.rate || ''} | ${field(b, /Commission:\s*([\d.]+)%/)} | ${field(b, /Material:\s*([^|]+)/)}`
    }).join('\n')
  }, [customers, bols])

  const paidFor = (id: string) => payments.filter((x) => x.bol_id === id).reduce((s, x) => s + Number(x.amount || 0), 0)
  const unpaidOf = (name: string) => bols
    .filter((b) => norm(b.principal_carrier_name) === norm(name) && b.status !== 'paid')
    .map((b) => ({ ...b, owed: Math.round((netOf(b) - paidFor(b.id)) * 100) / 100 }))
    .filter((b) => b.owed > 0.009)

  // Split a payment over that customer's oldest unpaid invoices
  function allocate(pay: Pay) {
    let left = Number(pay.amount) || 0
    const parts: { bol: any; amount: number }[] = []
    for (const b of unpaidOf(pay.customer)) {
      if (left <= 0.009) break
      const a = Math.min(left, b.owed)
      parts.push({ bol: b, amount: Math.round(a * 100) / 100 })
      left -= a
    }
    return { parts, left: Math.round(left * 100) / 100 }
  }

  // ── Dictation (Safari / Chrome speech recognition) ──
  const [listening, setListening] = useState(false)
  const recRef = useRef<any>(null)
  function startDictation() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      alert('Este navegador no deja dictar desde la app. Toca el cuadro de texto y usa el 🎤 del teclado.')
      return
    }
    const rec = new SR()
    rec.lang = 'es-US'
    rec.continuous = true
    rec.interimResults = true
    const base = text ? text.trim() + ' ' : ''
    rec.onresult = (ev: any) => {
      let said = ''
      for (let i = 0; i < ev.results.length; i++) said += ev.results[i][0].transcript
      setText(base + said)
    }
    rec.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') alert('Dale permiso al micrófono: Ajustes › Safari › Micrófono › Permitir.')
      setListening(false)
    }
    rec.onend = () => setListening(false)
    recRef.current = rec
    rec.start()
    setListening(true)
  }
  function stopDictation() { recRef.current?.stop(); setListening(false) }

  async function understand() {
    if (listening) stopDictation()
    if (!text.trim()) { alert('Primero toca 🎤 Dictar y cuéntame tu día.'); return }
    setBusy(true); setSavedDay(null)
    try {
      const res = await fetch('/api/parse-update', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          context: { today, customers: customerContext, materials: materials.join(', '), trucks: trucks.map((t) => t.name).join(', ') },
        }),
      })
      const data = await res.json()
      if (data.error) { alert('No se pudo entender: ' + data.error); return }
      setP(data)
    } catch (e: any) {
      alert('Error: ' + e.message)
    } finally { setBusy(false) }
  }

  const blank = (): Parsed => ({ invoices: [], expenses: [], payments: [], mileage: [], not_understood: '' })
  const edit = <K extends keyof Parsed>(k: K, i: number, patch: any) =>
    setP((cur) => { const n: any = { ...(cur || blank()) }; n[k] = [...n[k]]; n[k][i] = { ...n[k][i], ...patch }; return n })
  const remove = (k: 'invoices' | 'expenses' | 'payments' | 'mileage', i: number) =>
    setP((cur) => { const n: any = { ...(cur || blank()) }; n[k] = n[k].filter((_: any, j: number) => j !== i); return n })
  const add = (k: 'invoices' | 'expenses' | 'payments' | 'mileage', item: any) =>
    setP((cur) => { const n: any = { ...(cur || blank()) }; n[k] = [...n[k], item]; return n })

  async function saveAll() {
    if (!p) return
    setSaving(true)
    try {
      // Invoices
      for (const inv of p.invoices) {
        if (!inv.customer.trim() || !(inv.loads > 0)) continue
        if (!customers.some((c) => norm(c.name) === norm(inv.customer))) {
          await supabase.from('customers').insert({ name: inv.customer.trim() })
        }
        const total = Math.round(inv.loads * inv.rate * 100) / 100
        const commission = total * (Number(inv.commission_pct) || 0) / 100
        const { data: bol, error } = await supabase.from('bills_of_lading').insert({
          bill_no: inv.ticket_no || await nextInvoiceNo(), date: inv.date || today, truck_no: '1',
          principal_carrier_name: inv.customer.trim(), underlying_carrier: business,
          shipper_address: inv.address, point_of_origin: inv.address,
          billing_method: 'PER LOAD', rate: inv.rate, total_charges: total, status: 'draft',
          notes: `Material: ${inv.material || 'Dirt'} | Commission: ${Number(inv.commission_pct) || 0}% ($${commission.toFixed(2)}) | Net: $${(total - commission).toFixed(2)}`,
        }).select().single()
        if (error) throw error
        await supabase.from('bol_loads').insert(Array.from({ length: Math.round(inv.loads) }, (_, i) => ({
          bol_id: bol.id, row_number: i + 1, commodity: inv.material || 'Dirt', weight: '', tag_no: '',
        })))
      }
      // Expenses
      for (const e of p.expenses) {
        if (!(e.amount > 0)) continue
        const { error } = await supabase.from('expenses').insert({
          date: e.date || today, category: e.category, description: e.description, amount: e.amount,
          truck_no: (e.truck || '1').replace(/\D/g, '') || '1',
        })
        if (error) throw error
      }
      // Payments → oldest unpaid invoices of that customer
      for (const pay of p.payments) {
        for (const part of allocate(pay).parts) {
          const { error } = await supabase.from('payments').insert({
            bol_id: part.bol.id, amount: part.amount, method: pay.method, payment_date: pay.date || today, notes: pay.reference || '',
          })
          if (error) throw error
          if (part.amount >= part.bol.owed - 0.009) await supabase.from('bills_of_lading').update({ status: 'paid' }).eq('id', part.bol.id)
        }
      }
      // Mileage
      if (p.mileage.length) {
        const next = trucks.map((t) => {
          const m = p.mileage.find((x) => norm(x.truck) === norm(t.name)) || (trucks.length === 1 ? p.mileage[0] : undefined)
          return m && m.miles > 0 ? { ...t, mileage: m.miles } : t
        })
        await saveSetting('trucks', next)
      }
      const day = p.invoices[0]?.date || p.expenses[0]?.date || p.payments[0]?.date || today
      setP(null); setText(''); setSavedDay(day)
      await load()
    } catch (e: any) {
      alert('Error al guardar: ' + (e.message || e))
    } finally { setSaving(false) }
  }

  const amber = (inv: Inv, f: string) => inv.assumed?.includes(f) ? 'border-amber-400 bg-amber-50' : ''
  const count = p ? p.invoices.length + p.expenses.length + p.payments.length + p.mileage.length : 0

  return (
    <div className="max-w-lg mx-auto pb-24">
      <div className="flex items-center justify-between mb-4">
        <Link href="/" className="text-green-600 font-semibold">‹ Dashboard</Link>
        <h1 className="text-xl font-bold">Update del día</h1>
        <span className="w-20" />
      </div>

      {/* Talk or type — buttons above the box so the keyboard never covers them */}
      <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
        <div className="flex gap-2 mb-3">
          <button type="button" onClick={listening ? stopDictation : startDictation}
            className={`flex-[3] rounded-xl py-4 text-lg font-bold text-white active:scale-[0.98] ${listening ? 'bg-red-600 animate-pulse' : 'bg-gray-900'}`}>
            {listening ? '⏹ Parar' : '🎤 Dictar'}
          </button>
          <button type="button" onClick={understand} disabled={busy}
            className="flex-[2] rounded-xl py-4 text-base font-bold bg-yellow-500 text-black active:scale-[0.98] disabled:opacity-60">
            {busy ? 'Revisando…' : 'Revisar ›'}
          </button>
        </div>
        <p className="text-xs text-gray-500 mb-2">
          {listening ? 'Te estoy escuchando… habla normal. Toca ⏹ Parar cuando termines.' : 'Toca 🎤 Dictar y cuéntame tu día. También puedes escribir aquí:'}
        </p>
        <textarea className="input min-h-[120px] text-base" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Hoy hice 3 viajes de tierra a 400 para Hafco de 290 Strada Corta, gasté 120 de diesel y 60 de dompe, me pagó Tex 1100 por transfer, millaje 989,350" />
        {!p && <button type="button" onClick={() => setP(blank())} className="w-full mt-2 text-sm text-gray-500 underline">o llenarlo a mano</button>}
      </div>

      {/* Review */}
      {p && (
        <div className="space-y-4">
          {p.not_understood && <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-sm">⚠ No entendí: {p.not_understood}</div>}
          {p.invoices.some((i) => i.assumed?.length) && <p className="text-xs text-amber-700">Lo amarillo lo saqué de la última vez — revísalo.</p>}

          <Section title="🚛 Invoices" onAdd={() => add('invoices', { customer: '', is_new_customer: false, loads: 1, material: 'Dirt', rate: 0, address: '', date: today, ticket_no: '', commission_pct: 0, assumed: [] })}>
            {p.invoices.map((inv, i) => {
              const total = (inv.loads || 0) * (inv.rate || 0), net = total * (1 - (inv.commission_pct || 0) / 100)
              const known = customers.some((c) => norm(c.name) === norm(inv.customer))
              return (
                <Card key={i} onRemove={() => remove('invoices', i)}>
                  <Row label="Cliente"><input list="cust" className={`input ${amber(inv, 'customer')}`} value={inv.customer} onChange={(e) => edit('invoices', i, { customer: e.target.value })} /></Row>
                  {inv.customer && !known && <p className="text-xs text-blue-600 -mt-1 mb-1">Cliente nuevo — se va a crear</p>}
                  <div className="grid grid-cols-3 gap-2">
                    <Row label="Loads"><input type="number" inputMode="decimal" className="input" value={inv.loads} onChange={(e) => edit('invoices', i, { loads: parseFloat(e.target.value) || 0 })} /></Row>
                    <Row label="$ / load"><input type="number" inputMode="decimal" className={`input ${amber(inv, 'rate')}`} value={inv.rate} onChange={(e) => edit('invoices', i, { rate: parseFloat(e.target.value) || 0 })} /></Row>
                    <Row label="Comisión %"><input type="number" inputMode="decimal" className={`input ${amber(inv, 'commission_pct')}`} value={inv.commission_pct} onChange={(e) => edit('invoices', i, { commission_pct: parseFloat(e.target.value) || 0 })} /></Row>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Row label="Material"><input list="mats" className={`input ${amber(inv, 'material')}`} value={inv.material} onChange={(e) => edit('invoices', i, { material: e.target.value })} /></Row>
                    <Row label="Fecha"><input type="date" className="input" value={inv.date} onChange={(e) => edit('invoices', i, { date: e.target.value })} /></Row>
                  </div>
                  <Row label="Dirección"><input className={`input ${amber(inv, 'address')}`} value={inv.address} onChange={(e) => edit('invoices', i, { address: e.target.value })} /></Row>
                  <Row label="Ticket # (opcional)"><input className="input" value={inv.ticket_no} onChange={(e) => edit('invoices', i, { ticket_no: e.target.value })} /></Row>
                  <p className="text-right text-sm">Total {money(total)} · <b>Net {money(net)}</b></p>
                </Card>
              )
            })}
          </Section>

          <Section title="⛽ Gastos" onAdd={() => add('expenses', { category: 'Dompes', amount: 0, description: '', truck: '', date: today })}>
            {p.expenses.map((e, i) => (
              <Card key={i} onRemove={() => remove('expenses', i)}>
                <div className="grid grid-cols-2 gap-2">
                  <Row label="Tipo"><select className="input" value={e.category} onChange={(ev) => edit('expenses', i, { category: ev.target.value })}>
                    {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select></Row>
                  <Row label="Monto $"><input type="number" inputMode="decimal" className="input" value={e.amount} onChange={(ev) => edit('expenses', i, { amount: parseFloat(ev.target.value) || 0 })} /></Row>
                </div>
                <Row label="Descripción"><input className="input" value={e.description} onChange={(ev) => edit('expenses', i, { description: ev.target.value })} /></Row>
              </Card>
            ))}
          </Section>

          <Section title="💵 Cobros" onAdd={() => add('payments', { customer: '', amount: 0, method: 'bank_transfer', reference: '', date: today })}>
            {p.payments.map((pay, i) => {
              const a = allocate(pay)
              return (
                <Card key={i} onRemove={() => remove('payments', i)}>
                  <Row label="Quién pagó"><input list="cust" className="input" value={pay.customer} onChange={(e) => edit('payments', i, { customer: e.target.value })} /></Row>
                  <div className="grid grid-cols-2 gap-2">
                    <Row label="Monto $"><input type="number" inputMode="decimal" className="input" value={pay.amount} onChange={(e) => edit('payments', i, { amount: parseFloat(e.target.value) || 0 })} /></Row>
                    <Row label="Cómo"><select className="input" value={pay.method} onChange={(e) => edit('payments', i, { method: e.target.value })}>
                      {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Row>
                  </div>
                  <Row label="Cheque # / nota"><input className="input" value={pay.reference} onChange={(e) => edit('payments', i, { reference: e.target.value })} /></Row>
                  <div className="text-xs text-gray-600 mt-1 space-y-0.5">
                    {a.parts.map((x, j) => <p key={j}>→ {x.bol.bill_no ? '#' + x.bol.bill_no : 'factura'} del {x.bol.date}: <b>{money(x.amount)}</b>{x.amount >= x.bol.owed - 0.009 ? ' (queda pagada)' : ` (le quedan ${money(x.bol.owed - x.amount)})`}</p>)}
                    {pay.customer && !a.parts.length && <p className="text-red-600">No tiene facturas sin pagar con ese nombre.</p>}
                    {a.left > 0.009 && a.parts.length > 0 && <p className="text-red-600">Sobran {money(a.left)}: no hay más facturas pendientes de este cliente. Eso no se guarda.</p>}
                  </div>
                </Card>
              )
            })}
          </Section>

          <Section title="🛢️ Millaje" onAdd={() => add('mileage', { truck: trucks[0]?.name || 'Truck 1', miles: 0 })}>
            {p.mileage.map((m, i) => (
              <Card key={i} onRemove={() => remove('mileage', i)}>
                <div className="grid grid-cols-2 gap-2">
                  <Row label="Camión"><select className="input" value={m.truck} onChange={(e) => edit('mileage', i, { truck: e.target.value })}>
                    {trucks.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}</select></Row>
                  <Row label="Odómetro"><input type="number" inputMode="numeric" className="input" value={m.miles} onChange={(e) => edit('mileage', i, { miles: parseFloat(e.target.value) || 0 })} /></Row>
                </div>
              </Card>
            ))}
          </Section>

          <datalist id="cust">{customers.map((c) => <option key={c.name} value={c.name.trim()} />)}</datalist>
          <datalist id="mats">{materials.map((m) => <option key={m} value={m} />)}</datalist>

          <div className="flex gap-2">
            <button onClick={() => setP(null)} className="flex-1 border border-gray-300 rounded-xl py-3 font-semibold">Cancelar</button>
            <button onClick={saveAll} disabled={saving || !count} className="flex-[2] bg-green-600 disabled:opacity-50 text-white rounded-xl py-3 font-bold">
              {saving ? 'Guardando…' : `Guardar todo (${count})`}
            </button>
          </div>
        </div>
      )}

      {/* Day summary */}
      {!p && <DaySummary day={savedDay || today} justSaved={!!savedDay} bols={bols} trucks={trucks} />}
    </div>
  )
}

function DaySummary({ day, justSaved, bols, trucks }: { day: string; justSaved: boolean; bols: any[]; trucks: Truck[] }) {
  const [exp, setExp] = useState<any[]>([])
  const [pays, setPays] = useState<any[]>([])
  useEffect(() => {
    supabase.from('expenses').select('*').eq('date', day).then(({ data }) => setExp(data || []))
    supabase.from('payments').select('*').eq('payment_date', day).then(({ data }) => setPays(data || []))
  }, [day, bols])
  const inv = bols.filter((b) => b.date === day)
  const loads = inv.reduce((s, b) => s + (b.rate > 0 ? Math.round(b.total_charges / b.rate) : 1), 0)
  const billed = inv.reduce((s, b) => s + netOf(b), 0)
  const spent = exp.reduce((s, e) => s + Number(e.amount || 0), 0)
  const got = pays.reduce((s, x) => s + Number(x.amount || 0), 0)
  const byBol = Object.fromEntries(bols.map((b) => [b.id, b]))
  const label = new Date(day + 'T12:00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' })
  return (
    <div className="bg-white rounded-2xl shadow-sm p-4">
      {justSaved && <p className="text-green-700 font-semibold mb-2">✓ Guardado</p>}
      <h2 className="font-bold text-lg capitalize mb-3">Resumen · {label}</h2>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <Stat label="Loads" value={String(loads)} />
        <Stat label="Facturado (net)" value={money(billed)} />
        <Stat label="Gastos" value={money(spent)} color="text-red-600" />
        <Stat label="Cobrado" value={money(got)} color="text-green-700" />
      </div>
      <p className="text-center font-bold text-lg mb-3">Ganancia del día: <span className={billed - spent >= 0 ? 'text-green-700' : 'text-red-600'}>{money(billed - spent)}</span></p>
      {inv.length > 0 && <List title="Invoices">{inv.map((b) => <li key={b.id}><Link className="text-blue-700" href={`/bols/${b.id}`}>{b.principal_carrier_name}</Link> · {field(b, /Material:\s*([^|]+)/)} · {money(netOf(b))}</li>)}</List>}
      {exp.length > 0 && <List title="Gastos">{exp.map((e) => <li key={e.id}>{catLabel(e.category)}{e.description ? ` · ${e.description}` : ''} · {money(Number(e.amount))}</li>)}</List>}
      {pays.length > 0 && <List title="Cobros">{pays.map((x) => <li key={x.id}>{byBol[x.bol_id]?.principal_carrier_name || '—'} · {money(Number(x.amount))} · {x.method.replace('_', ' ')}</li>)}</List>}
      {trucks.filter((t) => t.mileage).map((t) => {
        const left = t.oil_mileage ? t.oil_interval - (t.mileage - t.oil_mileage) : null
        return <p key={t.id} className="text-sm text-gray-600 mt-2">🛢️ {t.name}: {t.mileage.toLocaleString()} mi{left !== null ? (left > 0 ? ` · faltan ${left.toLocaleString()} mi para el aceite` : ` · aceite pasado por ${(-left).toLocaleString()} mi`) : ''}</p>
      })}
    </div>
  )
}

function Section({ title, onAdd, children }: { title: string; onAdd: () => void; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-bold">{title}</h2>
        <button onClick={onAdd} className="text-green-700 text-sm font-semibold">+ Agregar</button>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}
function Card({ onRemove, children }: { onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="relative bg-white rounded-xl shadow-sm p-3 pr-8">
      <button onClick={onRemove} className="absolute top-2 right-2 text-gray-400 text-lg" aria-label="Quitar">×</button>
      {children}
    </div>
  )
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block mb-1.5"><span className="text-[11px] text-gray-500">{label}</span>{children}</label>
}
function Stat({ label, value, color = '' }: { label: string; value: string; color?: string }) {
  return <div className="bg-gray-50 rounded-lg p-2"><p className="text-[11px] text-gray-500">{label}</p><p className={`font-bold ${color}`}>{value}</p></div>
}
function List({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mb-2"><p className="text-xs font-semibold text-gray-500 uppercase">{title}</p><ul className="text-sm space-y-0.5">{children}</ul></div>
}
