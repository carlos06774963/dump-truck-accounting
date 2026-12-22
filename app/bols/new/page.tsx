'use client'
import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { DEFAULT_MATERIALS, getMaterials, getBusiness, rememberMaterial, nextInvoiceNo } from '@/lib/settings'
import { useConfirm } from '@/components/useConfirm'


const defaultForm = {
  bill_no: '',
  date: new Date().toISOString().split('T')[0],
  truck_no: '1',
  principal_carrier_name: '',
  custom_carrier: '',
  shipper: '',
  shipper_address: '',
  material: 'Gravel',
  custom_material: '',
  num_loads: '1',
  rate: '',
  commission_pct: '8',
}

export default function NewBolPage() {
  const [ask, confirmDialog] = useConfirm()
  const [form, setForm] = useState<any>(defaultForm)
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [bolPhoto, setBolPhoto] = useState<File | null>(null)
  const [bolPhotoPreview, setBolPhotoPreview] = useState<string | null>(null)
  const [customers, setCustomers] = useState<any[]>([])
  const [businessName, setBusinessName] = useState('Precision Care')
  const [duplicate, setDuplicate] = useState<any | null>(null)
  const [materials, setMaterials] = useState<string[]>(DEFAULT_MATERIALS)
  const [showPicker, setShowPicker] = useState(false)
  const [pickerSearch, setPickerSearch] = useState('')
  const [showNewCustomer, setShowNewCustomer] = useState(false)
  const emptyCustomer = { name: '', phone: '', email: '', address: '', city_state_zip: '' }
  const [newCustomer, setNewCustomer] = useState(emptyCustomer)
  const [savingCustomer, setSavingCustomer] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  // Edit mode: /bols/new?edit=<id> loads an existing invoice into this form
  const [editId, setEditId] = useState<string | null>(null)
  const [editing, setEditing] = useState<any | null>(null)

  useEffect(() => {
    supabase.from('customers').select('id,name,phone').order('name').then(({ data }) => setCustomers(data || []))
    getMaterials().then(setMaterials)
    getBusiness().then((b) => setBusinessName(b.name))
    const id = new URLSearchParams(window.location.search).get('edit')
    if (id) {
      setEditId(id)
      supabase.from('bills_of_lading').select('*').eq('id', id).single().then(({ data: b }) => {
        if (!b) return
        setEditing(b)
        const rate = parseFloat(b.rate) || 0
        const loads = rate > 0 && b.total_charges ? Math.round(b.total_charges / rate) : 1
        setForm({
          ...defaultForm,
          bill_no: b.bill_no || '',
          date: b.date || defaultForm.date,
          truck_no: b.truck_no || '',
          principal_carrier_name: b.principal_carrier_name || '',
          shipper: b.shipper || '',
          shipper_address: b.shipper_address || '',
          material: b.notes?.match(/Material:\s*([^|]+)/)?.[1]?.trim() || defaultForm.material,
          num_loads: String(loads),
          rate: rate ? String(rate) : '',
          commission_pct: b.notes?.match(/Commission:\s*([\d.]+)%/)?.[1] || defaultForm.commission_pct,
        })
      })
    }
  }, [])

  // A material on an old invoice that isn't in the list goes in the "Other" box
  useEffect(() => {
    if (!editing) return
    setForm((f: any) => (f.material !== 'Other' && !materials.includes(f.material)
      ? { ...f, custom_material: f.material, material: 'Other' } : f))
  }, [editing, materials])

  async function importFromContacts() {
    try {
      if (!('contacts' in navigator)) { alert('Tu navegador no permite abrir los contactos. Usa "Create New Customer".'); return }
      const props = ['name', 'tel', 'email', 'address']
      const supported: string[] = await (navigator as any).contacts.getProperties?.() || props
      const contacts = await (navigator as any).contacts.select(props.filter((p) => supported.includes(p)), { multiple: false })
      if (!contacts?.length) return
      const c = contacts[0]
      const addr = c.address?.[0]
      setNewCustomer({
        name: c.name?.[0] || '',
        phone: c.tel?.[0] || '',
        email: c.email?.[0] || '',
        address: addr?.addressLine?.join(' ') || '',
        city_state_zip: addr ? [addr.city, [addr.region, addr.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '',
      })
      setShowNewCustomer(true) // show the filled form so it can be checked before saving
    } catch (e) {}
  }

  async function createNewCustomer() {
    const c = Object.fromEntries(Object.entries(newCustomer).map(([k, v]) => [k, v.trim()])) as typeof newCustomer
    if (!c.name) { alert('Escribe el nombre del cliente'); return }
    setSavingCustomer(true)
    const { data, error } = await supabase.from('customers').insert(c).select('id,name,phone').single()
    setSavingCustomer(false)
    if (error) { alert('No se pudo guardar el cliente: ' + error.message); return }
    setCustomers(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
    set('principal_carrier_name', data.name)
    set('custom_carrier', '')
    setNewCustomer(emptyCustomer)
    setShowNewCustomer(false)
    setShowPicker(false)
  }


  // Warn as soon as the ticket # matches one already in the system
  useEffect(() => {
    const no = form.bill_no.trim()
    if (!no) { setDuplicate(null); return }
    const t = setTimeout(async () => {
      let q = supabase.from('bills_of_lading')
        .select('id,bill_no,date,principal_carrier_name').ilike('bill_no', no.replace(/[%_\\]/g, '\\$&'))
      if (editId) q = q.neq('id', editId)
      const { data } = await q.limit(1)
      setDuplicate(data && data.length ? data[0] : null)
    }, 400)
    return () => clearTimeout(t)
  }, [form.bill_no, editId])

  function set(key: string, val: string) {
    setForm((f: any) => ({ ...f, [key]: val }))
  }

  const numLoads = parseFloat(form.num_loads) || 0
  const rate = parseFloat(form.rate) || 0
  const total = numLoads * rate
  const commissionPct = parseFloat(form.commission_pct) || 0
  const commission = total * (commissionPct / 100)
  const net = total - commission
  const material = form.material === 'Other' ? form.custom_material : form.material
  const carrierName = form.principal_carrier_name === '__other__' ? form.custom_carrier : form.principal_carrier_name

  function toIsoDate(val: string): string {
    if (!val) return ''
    const v = String(val).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
    // 2026-6-3 or 2026/06/03
    let m = v.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/)
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    // US order: 06/23/2026, 6-23-26, 6.23.2026
    m = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/)
    if (m) {
      const y = m[3].length === 2 ? '20' + m[3] : m[3]
      return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    }
    // Month names: "Jun 23, 2026", "23 June 2026"
    const d = new Date(v)
    if (!isNaN(d.getTime()) && d.getFullYear() > 2000) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    return ''
  }


  async function handleScan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setScanning(true)
    try {
      const { convertToJpeg } = await import('@/lib/imageToJpeg')
      const jpeg = await convertToJpeg(file)
      const path = 'bol-' + Date.now() + '.jpg'
      const { error: upErr } = await supabase.storage.from('photoscanning').upload(path, jpeg, { contentType: 'image/jpeg', upsert: true })
      if (upErr) { alert('Upload failed: ' + upErr.message); setScanning(false); return }
      const { data: urlData } = supabase.storage.from('photoscanning').getPublicUrl(path)
      const res = await fetch('/api/scan-bol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: urlData.publicUrl }),
      })
      const data = await res.json()
      supabase.storage.from('photoscanning').remove([path]).catch(() => {})
      if (data.error === 'not_ticket') {
        alert(`Esa foto no parece un ticket${data.what ? ` (se ve: ${data.what})` : ''}.\n\nTómale foto al ticket o bill of lading e inténtalo otra vez.`)
        setScanning(false); return
      }
      if (data.error) { alert('Scan failed: ' + data.error); setScanning(false); return }
      const loads = Array.isArray(data.loads) ? data.loads.length : (typeof data.loads === 'number' ? data.loads : null)
      // Use the scanned photo as the attached BOL photo — no need to take it twice
      const scannedFile = new File([jpeg], 'bol.jpg', { type: 'image/jpeg' })
      setBolPhoto(scannedFile)
      setBolPhotoPreview(URL.createObjectURL(scannedFile))
      // Material comes back per load as "commodity"
      const commodity = (Array.isArray(data.loads) && data.loads[0]?.commodity || '').trim()
      const known = materials.find((m) => m.toLowerCase() === commodity.toLowerCase())
      const materialFields = !commodity ? {} : known ? { material: known } : { material: 'Other', custom_material: commodity }
      setForm((f: any) => ({
        ...f,
        ...materialFields,
        bill_no: data.bill_no || f.bill_no,
        date: toIsoDate(data.date) || f.date,
        truck_no: data.truck_no || f.truck_no,
        principal_carrier_name: data.principal_carrier_name || f.principal_carrier_name,
        shipper: data.shipper || f.shipper,
        shipper_address: data.point_of_origin || data.shipper_address || f.shipper_address,
        rate: data.rate ? String(data.rate) : f.rate,
        num_loads: loads ? String(loads) : f.num_loads,
      }))
      setScanning(false)
    } catch (err: any) {
      alert('Scan failed: ' + (err?.message || 'unknown error'))
      setScanning(false)
    }
  }

  function handleBolPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBolPhoto(file)
    setBolPhotoPreview(URL.createObjectURL(file))
  }

  async function handleSave(status: string) {
    if (duplicate && !(await ask(`Ticket #${duplicate.bill_no} ya está en el sistema (${duplicate.date || 'sin fecha'} · ${duplicate.principal_carrier_name || 'sin cliente'}).\n\n¿Guardar de todos modos?`, { okText: 'Guardar de todos modos' }))) return
    setSaving(true)
    const hadPhoto = /has_photo:true/.test(editing?.notes || '')
    const record = {
      bill_no: form.bill_no.trim() || await nextInvoiceNo(),
      date: form.date,
      truck_no: form.truck_no,
      principal_carrier_name: carrierName,
      underlying_carrier: businessName,
      shipper: form.shipper,
      shipper_address: form.shipper_address,
      point_of_origin: form.shipper_address,
      billing_method: 'PER LOAD',
      rate: rate,
      total_charges: total,
      notes: `Material: ${material} | Commission: ${commissionPct}% ($${commission.toFixed(2)}) | Net: $${net.toFixed(2)}${bolPhoto || hadPhoto ? ' | has_photo:true' : ''}`,
    }
    const { data: bol, error } = editId
      ? await supabase.from('bills_of_lading').update(record).eq('id', editId).select().single()
      : await supabase.from('bills_of_lading').insert({ ...record, status }).select().single()

    if (error) { alert('Error: ' + error.message); setSaving(false); return }
    if (form.material === 'Other') await rememberMaterial(material)

    const loadRows = Array.from({ length: numLoads }, (_, i) => ({
      bol_id: bol.id,
      row_number: i + 1,
      commodity: material,
      weight: '',
      tag_no: '',
    }))
    if (editId) await supabase.from('bol_loads').delete().eq('bol_id', bol.id)
    if (loadRows.length) await supabase.from('bol_loads').insert(loadRows)

    if (bolPhoto) {
      const path = 'bol-doc-' + bol.id + '.jpg'
      await supabase.storage.from('photoscanning').upload(path, bolPhoto, { upsert: true })
    }

    window.location.href = '/bols/' + bol.id
  }

  return (
    <div className="max-w-lg mx-auto">
      {confirmDialog}
      <div className="flex items-center justify-between mb-6">
        <div>
          {editId && <a href={'/bols/' + editId} className="text-green-600 font-semibold text-sm">‹ Cancelar</a>}
          <h1 className="text-2xl font-bold">{editId ? 'Edit Invoice' : 'New Invoice'}</h1>
        </div>
        <div>
          <button
            onClick={() => document.getElementById('scan-input')?.click()}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-medium"
            disabled={scanning}
          >
            {scanning ? 'Scanning...' : '📷 Scan'}
          </button>
          <input id="scan-input" type="file" accept="image/*" className="hidden" onChange={handleScan} />
        </div>
      </div>

      {scanning && (
        <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4 text-blue-700 text-sm">
          Reading ticket... about 15 seconds.
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-5 space-y-4">

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Ticket #</label>
            <input className={`input ${duplicate ? 'border-red-400' : ''}`} value={form.bill_no} onChange={(e) => set('bill_no', e.target.value)} placeholder="e.g. 10452" />
            {duplicate && (
              <a href={'/bols/' + duplicate.id} target="_blank" className="block text-xs text-red-600 mt-1">
                ⚠ Ya existe: {duplicate.date} · {duplicate.principal_carrier_name || 'sin cliente'} — ver
              </a>
            )}
          </div>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={form.date} onChange={(e) => set('date', e.target.value)} />
          </div>
        </div>

        <div>
          <label className="label">Truck #</label>
          <input className="input" value={form.truck_no} onChange={(e) => set('truck_no', e.target.value)} />
        </div>

        <div>
          <label className="label">Customer <span className="text-gray-400 font-normal text-xs">principal carrier</span></label>
          <button type="button" onClick={() => { setShowPicker(true); setPickerSearch(''); setTimeout(() => searchRef.current?.focus(), 100) }}
            className="input text-left w-full flex items-center justify-between">
            <span className={carrierName ? 'text-gray-900' : 'text-gray-400'}>{carrierName || '— Select customer —'}</span>
            <span className="text-gray-400 text-xs">▼</span>
          </button>
        </div>

        {/* Customer Picker Modal */}
        {showPicker && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center" onClick={() => setShowPicker(false)}>
            <div className="bg-white w-full max-w-lg rounded-t-2xl flex flex-col" style={{maxHeight:'85vh'}} onClick={e => e.stopPropagation()}>
              <div className="flex justify-center pt-3 pb-1"><div className="w-10 h-1 bg-gray-300 rounded-full" /></div>
              <div className="flex items-center justify-between px-5 py-3">
                <h2 className="font-bold text-base">Select Customer</h2>
                <button onClick={() => setShowPicker(false)} className="text-gray-400 text-sm">Cancel</button>
              </div>
              {/* Search + list hidden while creating a new customer, so the form has room */}
              {!showNewCustomer && <>
              <div className="px-4 pb-3">
                <input ref={searchRef} className="w-full bg-gray-100 rounded-xl px-4 py-2.5 text-sm outline-none" placeholder="Search customers..."
                  value={pickerSearch} onChange={e => setPickerSearch(e.target.value)} />
              </div>
              {/* List */}
              <div className="overflow-y-auto flex-1 divide-y divide-gray-100">
                {customers.filter(c => c.name.toLowerCase().includes(pickerSearch.toLowerCase())).map(c => (
                  <button key={c.id} type="button" onClick={() => { set('principal_carrier_name', c.name); set('custom_carrier', ''); setShowPicker(false) }}
                    className="w-full text-left px-5 py-4 hover:bg-gray-50 active:bg-gray-100 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{c.name}</p>
                      {c.phone && <p className="text-xs text-gray-400">{c.phone}</p>}
                    </div>
                    {carrierName === c.name && <span className="text-green-600 text-lg">✓</span>}
                  </button>
                ))}
                {customers.filter(c => c.name.toLowerCase().includes(pickerSearch.toLowerCase())).length === 0 && (
                  <p className="text-center text-gray-400 py-6 text-sm">No customers found</p>
                )}
              </div>
              </>}
              {/* Actions */}
              {!showNewCustomer ? (
                <div className="border-t divide-y divide-gray-100">
                  <button type="button" onClick={() => setShowNewCustomer(true)}
                    className="w-full py-4 text-center text-green-600 font-semibold text-base">Create New Customer</button>
                  <button type="button" onClick={importFromContacts}
                    className="w-full py-4 text-center text-green-600 font-semibold text-base">Import From Address Book</button>
                </div>
              ) : (
                <div className="border-t px-4 py-4 space-y-2 overflow-y-auto">
                  <p className="font-semibold text-sm">Nuevo cliente</p>
                  {([
                    ['name', 'Nombre o compañía *', 'text', 'name'],
                    ['phone', 'Teléfono', 'tel', 'tel'],
                    ['email', 'Email', 'email', 'email'],
                    ['address', 'Dirección', 'text', 'street-address'],
                    ['city_state_zip', 'Ciudad, Estado, Zip', 'text', 'address-level2'],
                  ] as const).map(([k, ph, type, ac], i) => (
                    <input key={k} type={type} autoComplete={ac} className="input" placeholder={ph} autoFocus={i === 0}
                      value={newCustomer[k]} onChange={(e) => setNewCustomer((c) => ({ ...c, [k]: e.target.value }))} />
                  ))}
                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={() => { setShowNewCustomer(false); setNewCustomer(emptyCustomer) }} className="flex-1 border border-gray-300 rounded py-2 text-sm">Cancelar</button>
                    <button type="button" onClick={createNewCustomer} disabled={savingCustomer} className="flex-1 bg-yellow-500 rounded py-2 text-sm font-semibold">
                      {savingCustomer ? 'Guardando...' : 'Guardar cliente'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="label">Shipper</label>
          <input className="input" value={form.shipper} onChange={(e) => set('shipper', e.target.value)} />
        </div>

        <div>
          <label className="label">Address <span className="text-gray-400 font-normal text-xs">point of origin</span></label>
          <input className="input" value={form.shipper_address} onChange={(e) => set('shipper_address', e.target.value)} />
        </div>

        <div>
          <label className="label">Material</label>
          <select className="input" value={form.material} onChange={(e) => set('material', e.target.value)}>
            {materials.map((m) => <option key={m}>{m}</option>)}
            <option value="Other">Other / New material...</option>
          </select>
          {form.material === 'Other' && (
            <input className="input mt-2" placeholder="Type material name" value={form.custom_material} onChange={(e) => set('custom_material', e.target.value)} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label"># of Loads</label>
            <input type="number" className="input" value={form.num_loads} onChange={(e) => set('num_loads', e.target.value)} min="1" />
          </div>
          <div>
            <label className="label">Price per Load $</label>
            <input type="number" className="input" value={form.rate} onChange={(e) => set('rate', e.target.value)} placeholder="0.00" />
          </div>
        </div>

        {/* Calculated summary */}
        <div className="bg-gray-50 rounded p-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Total ({numLoads} loads × ${rate.toFixed(2)})</span>
            <span className="font-semibold">${total.toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Commission</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="w-16 border rounded px-2 py-1 text-right text-sm"
                value={form.commission_pct}
                onChange={(e) => set('commission_pct', e.target.value)}
              />
              <span className="text-gray-500">%</span>
              <span className="font-semibold text-red-600">-${commission.toFixed(2)}</span>
            </div>
          </div>
          <div className="flex justify-between border-t pt-2 font-bold text-base">
            <span>Net</span>
            <span className="text-green-700">${net.toFixed(2)}</span>
          </div>
        </div>

        {/* Attach BOL photo */}
        <div>
          <label className="label">Attach Physical BOL Photo</label>
          <div
            onClick={() => document.getElementById('bol-photo-input')?.click()}
            className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center cursor-pointer hover:border-yellow-400 transition-colors"
          >
            {bolPhotoPreview ? (
              <img src={bolPhotoPreview} alt="BOL" className="max-h-48 mx-auto rounded object-contain" />
            ) : (
              <div className="text-gray-400 text-sm">
                <div className="text-2xl mb-1">📄</div>
                Tap to take photo or choose from library
              </div>
            )}
          </div>
          <input id="bol-photo-input" type="file" accept="image/*" className="hidden" onChange={handleBolPhoto} />
          {bolPhoto && <p className="text-xs text-green-600 mt-1">Photo ready — will be saved with this ticket</p>}
        </div>

        <div className="flex gap-3 pt-2">
          <button
            onClick={() => handleSave('draft')}
            disabled={saving}
            className="bg-yellow-500 hover:bg-yellow-600 text-black px-5 py-2 rounded font-semibold flex-1"
          >
            {saving ? 'Saving...' : editId ? 'Save Changes' : 'Save Invoice'}
          </button>
        </div>
      </div>
    </div>
  )
}
