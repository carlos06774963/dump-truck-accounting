'use client'
import { useEffect, useState } from 'react'
import { Business, DEFAULT_BUSINESS, getBusiness, getMaterials, saveSetting } from '@/lib/settings'

export default function SettingsPage() {
  const [business, setBusiness] = useState<Business>(DEFAULT_BUSINESS)
  const [materials, setMaterials] = useState<string[]>([])
  const [newMaterial, setNewMaterial] = useState('')
  const [loading, setLoading] = useState(true)
  const [savedMsg, setSavedMsg] = useState('')
  const [savingBiz, setSavingBiz] = useState(false)

  useEffect(() => {
    Promise.all([getBusiness(), getMaterials()]).then(([b, m]) => {
      setBusiness(b)
      setMaterials(m)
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

  function removeMaterial(m: string) {
    if (!confirm(`Remove "${m}" from the list? Past invoices keep it.`)) return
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
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold">Settings</h1>
        {savedMsg && <span className="text-sm text-green-600 font-medium">✓ {savedMsg}</span>}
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
