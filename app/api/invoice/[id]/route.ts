import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data, error } = await supabase
    .from('bills_of_lading')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Record first view
  const isPreview = req.nextUrl.searchParams.get('preview') === '1'
  if (!data.viewed_at && !isPreview) {
    await supabase
      .from('bills_of_lading')
      .update({ viewed_at: new Date().toISOString() })
      .eq('id', id)
  }

  const { data: biz } = await supabase.from('app_settings').select('value').eq('key', 'business').maybeSingle()
  // Customer's own contact info + what has been paid, for Bill To and Balance Due
  const name = (data.principal_carrier_name || '').trim()
  const [{ data: custs }, { data: pays }] = await Promise.all([
    supabase.from('customers').select('name,address,city_state_zip,phone,email').ilike('name', name || '__none__'),
    supabase.from('payments').select('amount').eq('bol_id', id),
  ])
  const paid = (pays || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0)
  return NextResponse.json({ ...data, _business: biz?.value || null, _customer: custs?.[0] || null, _paid: paid })
}
