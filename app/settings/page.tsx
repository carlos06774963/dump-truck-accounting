'use client'
import { useEffect, useState } from 'react'
import { Business, DEFAULT_BUSINESS, getBusiness, getMaterials, saveSetting, Truck, Reminder, Repeat, getTrucks, getReminders, newId } from '@/lib/settings'
import { useConfirm } from '@/components/useConfirm'

export default function SettingsPage() {
  const [ask, confirmDialog] = useConfirm()
  const [business, setBusiness] = useState<Business>(DEFAULT_BUSINESS)
  const [materials, setMaterials] = useState<string[]>([])
  const [newMaterial, setNewMaterial] = useState('')
  const [loading, setLoading] = useState(true)
  const [savedMsg, setSavedMsg] = useState('')
  const [savingBiz, setSavingBiz] = useState(false)
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [reminders, setReminders] = useState<Reminder[]>([])

  useEffect(() => {
    Promise.all([getBusiness(), getMaterials(), getTrucks(), getReminders()]).then(([b, m, t, r]) => {
      setBusiness(b)
      setMaterials(m)
      setTrucks(t)
      setReminders(r)
      setLoading(false)
    })
  }, [])

  function flash(msg: string) {
    setSavedMsg(msg)
    setTimeout(() => setSavedMsg(''), 2000)
  }

  async function saveMaterials(list: string[]) {
    const prev = materials
    setMaterials(list)
    const { error } = await saveSetting('materials', list)
    if (error) { setMaterials(prev); alert('Could not save: ' + error.message); return }
    flash('Materials saved')
  }

  function addMaterial() {
    const m = newMaterial.trim()
    if (!m) return
    if (materials.some((a) => a.toLowerCase() === m.toLowerCase())) { alert(m + ' is already in the list'); return }
    setNewMaterial('')
    saveMaterials([...materials, m])
  }

  async function removeMaterial(m: string) {
    if (!(await ask(`¿Quitar "${m}" de la lista?\nLas facturas anteriores no cambian.`, { okText: 'Quitar', danger: true }))) return
    saveMaterials(materials.filter((a) => a !== m))
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= materials.length) return
    const list = [...materials]
    ;[list[i], list[j]] = [list[j], list[i]]
    saveMaterials(list)
  }

  async function saveBusiness() {
    if (!business.name.trim()) { alert('Business name is required'); return }
    setSavingBiz(true)
    const { error } = await saveSetting('business', business)
    setSavingBiz(false)
    if (error) { alert('Could not save: ' + error.message); return }
    flash('Business info saved')
  }

  async function saveList(key: string, value: unknown, msg: string) {
    const { error } = await saveSetting(key, value)
    if (error) { alert('Could not save: ' + error.message); return }
    flash(msg)
  }

  function setTruck(i: number, k: keyof Truck, v: string) {
    setTrucks((list) => list.map((t, j) => j !== i ? t : { ...t, [k]: k === 'name' ? v : (parseInt(v.replace(/\D/g, '')) || 0) }))
  }
  function setReminder(i: number, k: keyof Reminder, v: string) {
    setReminders((list) => list.map((r, j) => j !== i ? r : { ...r, [k]: v }))
  }

  if (loading) return <p className="text-center text-gray-400 py-10">Loading...</p>

  const field = (key: keyof Business, label: string, placeholder = '') => (
    <div>
      <label className="label">{label}</label>
      <input className="input" value={business[key]} placeholder={placeholder}
        onChange={(e) => setBusiness({ ...business, [key]: e.target.value })} />
    </div>
  )

  return (
    <div className="max-w-lg mx-auto">
      {confirmDialog}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold">Settings</h1>
        {savedMsg && <span className="text-sm text-green-600 font-medium">✓ {savedMsg}</span>}
      </div>

      {/* Important dates */}
      <h2 className="font-bold text-base mb-2 px-1">Fechas importantes</h2>
      <p className="text-sm text-gray-400 mb-3 px-1">Salen en el Dashboard con cuántos días faltan.</p>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100 mb-3">
        {reminders.map((r, i) => (
          <div key={r.id} className="px-4 py-3 space-y-2">
            <div className="flex items-center gap-2">
              <input className="input flex-1 font-medium" value={r.name} placeholder="Nombre, ej. Registration"
                onChange={(e) => setReminder(i, 'name', e.target.value)} />
              <button onClick={async () => { if (await ask(`¿Quitar "${r.name || 'esta fecha'}"?\nDespués toca Guardar fechas.`, { okText: 'Quitar', danger: true })) setReminders((list) => list.filter((_, j) => j !== i)) }}
                className="w-8 h-8 text-gray-300 hover:text-red-500 text-xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input type="date" className="input col-span-1" value={r.date} onChange={(e) => setReminder(i, 'date', e.target.value)} />
              <select className="input" value={r.repeat} onChange={(e) => setReminder(i, 'repeat', e.target.value as Repeat)}>
                <option value="monthly">Cada mes</option>
                <option value="quarterly">Cada 3 meses</option>
                <option value="yearly">Cada año</option>
                <option value="none">Una vez</option>
              </select>
              <input className="input" placeholder="$ monto" value={r.amount || ''} onChange={(e) => setReminder(i, 'amount', e.target.value)} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 mb-8">
        <button onClick={() => setReminders([...reminders, { id: newId(), name: '', date: '', repeat: 'yearly' }])}
          className="flex-1 border border-gray-300 rounded py-2 text-sm font-medium">+ Agregar fecha</button>
        <button onClick={() => saveList('reminders', reminders.filter((r) => r.name.trim()), 'Fechas guardadas')}
          className="flex-1 bg-yellow-500 hover:bg-yellow-600 text-black font-semibold rounded py-2 text-sm">Guardar fechas</button>
      </div>

      {/* Trucks */}
      <h2 className="font-bold text-base mb-2 px-1">Camiones · cambio de aceite</h2>
      <p className="text-sm text-gray-400 mb-3 px-1">Actualiza el millaje actual seguido para que el Dashboard te avise cuándo toca.</p>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100 mb-3">
        {trucks.map((t, i) => (
          <div key={t.id} className="px-4 py-3 space-y-2">
            <div className="flex items-center gap-2">
              <input className="input flex-1 font-medium" value={t.name} onChange={(e) => setTruck(i, 'name', e.target.value)} />
              <button onClick={async () => { if (await ask(`¿Quitar "${t.name}"?\nDespués toca Guardar camiones.`, { okText: 'Quitar', danger: true })) setTrucks((list) => list.filter((_, j) => j !== i)) }}
                className="w-8 h-8 text-gray-300 hover:text-red-500 text-xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><label className="text-xs text-gray-400">Millaje actual</label>
                <input inputMode="numeric" className="input" value={t.mileage || ''} onChange={(e) => setTruck(i, 'mileage', e.target.value)} /></div>
              <div><label className="text-xs text-gray-400">Último aceite (millas)</label>
                <input inputMode="numeric" className="input" value={t.oil_mileage || ''} onChange={(e) => setTruck(i, 'oil_mileage', e.target.value)} /></div>
              <div><label className="text-xs text-gray-400">Cada (millas)</label>
                <input inputMode="numeric" className="input" value={t.oil_interval || ''} onChange={(e) => setTruck(i, 'oil_interval', e.target.value)} /></div>
            </div>
            <button onClick={() => setTruck(i, 'oil_mileage', String(t.mileage))} disabled={!t.mileage}
              className="text-xs text-green-600 font-semibold disabled:opacity-30">✓ Le acabo de cambiar el aceite (usar millaje actual)</button>
          </div>
        ))}
      </div>
      <div className="flex gap-2 mb-8">
        <button onClick={() => setTrucks([...trucks, { id: newId(), name: 'Truck ' + (trucks.length + 1), mileage: 0, oil_mileage: 0, oil_interval: 10000 }])}
          className="flex-1 border border-gray-300 rounded py-2 text-sm font-medium">+ Agregar camión</button>
        <button onClick={() => saveList('trucks', trucks, 'Camiones guardados')}
          className="flex-1 bg-yellow-500 hover:bg-yellow-600 text-black font-semibold rounded py-2 text-sm">Guardar camiones</button>
      </div>

      {/* Materials */}
      <h2 className="font-bold text-base mb-2 px-1">Materials</h2>
      <p className="text-sm text-gray-400 mb-3 px-1">These show in the Material dropdown on new invoices.</p>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100 mb-3">
        {materials.map((m, i) => (
          <div key={m} className="flex items-center justify-between px-4 py-3">
            <span className="font-medium text-gray-900">{m}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => move(i, -1)} disabled={i === 0}
                className="w-8 h-8 text-gray-400 disabled:opacity-20 hover:text-gray-700">↑</button>
              <button onClick={() => move(i, 1)} disabled={i === materials.length - 1}
                className="w-8 h-8 text-gray-400 disabled:opacity-20 hover:text-gray-700">↓</button>
              <button onClick={() => removeMaterial(m)}
                className="w-8 h-8 text-gray-300 hover:text-red-500 text-xl leading-none">×</button>
            </div>
          </div>
        ))}
        {materials.length === 0 && <p className="text-center text-gray-400 py-6 text-sm">No materials yet</p>}
      </div>
      <div className="flex gap-2 mb-8">
        <input className="input flex-1" placeholder="New material, e.g. Base" value={newMaterial}
          onChange={(e) => setNewMaterial(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMaterial()} />
        <button onClick={addMaterial} className="bg-yellow-500 hover:bg-yellow-600 text-black font-semibold px-4 rounded">Add</button>
      </div>

      {/* Business info */}
      <h2 className="font-bold text-base mb-2 px-1">Business Info</h2>
      <p className="text-sm text-gray-400 mb-3 px-1">Printed at the top of every invoice you send.</p>
      <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4 mb-10">
        {field('name', 'Business Name')}
        {field('address', 'Street Address')}
        {field('city', 'City, State, Zip', 'Sylmar, CA 91342')}
        {field('phone', 'Phone')}
        {field('email', 'Email')}
        <button onClick={saveBusiness} disabled={savingBiz}
          className="w-full bg-yellow-500 hover:bg-yellow-600 text-black font-semibold py-2.5 rounded">
          {savingBiz ? 'Saving...' : 'Save Business Info'}
        </button>
      </div>
    </div>
  )
}
