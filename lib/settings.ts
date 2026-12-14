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
