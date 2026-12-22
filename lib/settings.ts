import { supabase } from '@/lib/supabase'

export type Business = { name: string; address: string; city: string; phone: string; email: string }

export const DEFAULT_BUSINESS: Business = {
  name: 'Precision Care',
  address: '13745 Sayre St',
  city: 'Sylmar, CA 91342',
  phone: '(818) 793-9955',
  email: 'precisioncarecouriers@gmail.com',
}

export const DEFAULT_MATERIALS = ['Dirt', 'Gravel', 'Asphalt', 'Concrete', 'Mix Material']

// Settings live in the app_settings table as key → JSON value.
async function getSetting<T>(key: string): Promise<T | null> {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle()
  if (error || !data) return null
  return data.value as T
}

export async function saveSetting(key: string, value: unknown) {
  return supabase.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() })
}

export async function getBusiness(): Promise<Business> {
  const saved = await getSetting<Partial<Business>>('business')
  return { ...DEFAULT_BUSINESS, ...(saved || {}) }
}

// Saved list if one exists; otherwise defaults plus every material used on past invoices.
export async function getMaterials(): Promise<string[]> {
  const saved = await getSetting<string[]>('materials')
  if (saved && saved.length) return saved
  const { data } = await supabase.from('bills_of_lading').select('notes')
  const all = [...DEFAULT_MATERIALS]
  ;(data || []).forEach((b: any) => {
    const m = b.notes?.match(/Material:\s*([^|]+)/)?.[1]?.trim()
    if (m && !all.some((a) => a.toLowerCase() === m.toLowerCase())) all.push(m)
  })
  return all
}

// Add a material typed on an invoice to the saved list (no-op if already there).
export async function rememberMaterial(name: string) {
  const m = name.trim()
  if (!m) return
  const list = await getMaterials()
  if (list.some((a) => a.toLowerCase() === m.toLowerCase())) return
  await saveSetting('materials', [...list, m])
}

// ── Trucks (oil change tracking) ──────────────────────────────────────────────
export type Truck = {
  id: string
  name: string            // e.g. "Truck 1"
  mileage: number         // current odometer
  oil_mileage: number     // odometer at last oil change
  oil_interval: number    // miles between oil changes
}

export const DEFAULT_TRUCKS: Truck[] = [
  { id: 't1', name: 'Truck 1', mileage: 0, oil_mileage: 0, oil_interval: 10000 },
]

export async function getTrucks(): Promise<Truck[]> {
  const saved = await getSetting<Truck[]>('trucks')
  return saved && saved.length ? saved : DEFAULT_TRUCKS
}

// ── Important dates (insurance, road tax, permits…) ───────────────────────────
export type Repeat = 'none' | 'monthly' | 'quarterly' | 'yearly'
export type Reminder = { id: string; name: string; date: string; repeat: Repeat; amount?: string }

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 'insurance', name: 'Pago de Insurance', date: '', repeat: 'monthly' },
  { id: 'road_tax', name: 'Road Tax (2290)', date: '', repeat: 'yearly' },
  { id: 'mcp', name: 'Motor Carrier Permit vence', date: '', repeat: 'yearly' },
]

export async function getReminders(): Promise<Reminder[]> {
  const saved = await getSetting<Reminder[]>('reminders')
  return saved && saved.length ? saved : DEFAULT_REMINDERS
}

// 'YYYY-MM-DD' → local Date (no timezone shift)
export function parseDay(s: string): Date | null {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null
}

export function toDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function daysUntil(s: string): number | null {
  const d = parseDay(s)
  if (!d) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  return Math.round((d.getTime() - today.getTime()) / 86400000)
}

// Next due date after marking a reminder as done (keeps day of month, clamps e.g. Jan 31 → Feb 28)
export function nextDate(s: string, repeat: Repeat): string {
  const d = parseDay(s)
  if (!d || repeat === 'none') return s
  const months = repeat === 'monthly' ? 1 : repeat === 'quarterly' ? 3 : 12
  const day = d.getDate()
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDay))
  return toDay(target)
}

export function newId() {
  return Math.random().toString(36).slice(2, 10)
}

// ── Invoice numbers: continue the Joist numbering (J852 → 853, 854…) ─────────
export async function nextInvoiceNo(): Promise<string> {
  const { data } = await supabase.from('bills_of_lading').select('bill_no')
  let max = 0
  for (const r of data || []) {
    const m = String(r.bill_no || '').trim().match(/^J?(\d{1,5})$/i)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return String(max + 1)
}
