import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

export const maxDuration = 60

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const EXPENSE_CATEGORIES = ['Dompes', 'Fuel', 'Materials', 'Parts', 'Mechanic', 'Maintenance', 'Tires', 'Insurance', 'Registration', 'Tolls', 'Wash', 'Permits', 'Other']

const str = { type: 'string' }
const num = { type: 'number' }
const obj = (properties: Record<string, unknown>) => ({
  type: 'object', additionalProperties: false, properties, required: Object.keys(properties),
})

// Everything the driver can report in one "update del día"
const SCHEMA = obj({
  invoices: {
    type: 'array',
    items: obj({
      customer: str,          // exact name from the customer list when it matches
      is_new_customer: { type: 'boolean' },
      loads: num,
      material: str,
      rate: num,              // price per load
      address: str,           // job site / point of origin
      date: str,              // YYYY-MM-DD
      ticket_no: str,
      commission_pct: num,
      assumed: { type: 'array', items: { type: 'string', enum: ['rate', 'address', 'material', 'commission_pct', 'customer', 'date'] } },
    }),
  },
  expenses: {
    type: 'array',
    items: obj({ category: { type: 'string', enum: EXPENSE_CATEGORIES }, amount: num, description: str, truck: str, date: str }),
  },
  payments: {
    type: 'array',
    items: obj({ customer: str, amount: num, method: { type: 'string', enum: ['cash', 'check', 'bank_transfer', 'credit'] }, reference: str, date: str }),
  },
  mileage: { type: 'array', items: obj({ truck: str, miles: num }) },
  not_understood: str,
})

export async function POST(req: NextRequest) {
  try {
    const { text, context } = await req.json()
    if (!text?.trim()) return NextResponse.json({ error: 'Escribe o dicta tu update' }, { status: 400 })

    const system = `You turn a dump-truck owner's spoken daily update (Spanish, English or Spanglish, dictated by voice so words may be misspelled) into records for his accounting app.

Vocabulary: "viajes", "cargas", "loads" = loads. "tierra" = Dirt. "base", "road base" = Road Base. "mix", "mezcla" = Mix Material. "grava", "gravel" = Gravel. "asfalto" = Asphalt. "concreto" = Concrete. "arena" = Sand. "dompe", "dump", "tiradero" = a Dompes expense (dump fee). "diesel", "gas", "gasolina" = Fuel expense. "puse", "le puse", "eché", "heché", "le eché", "cargué", "gasté", "pagué" + an amount + something = money the driver SPENT, so it is an expense (e.g. "puse 300 de diesel" = Fuel expense $300; "eché 80 de dompe" = Dompes $80) — never a payment received. "me pagó", "cobré" = a payment received. "millaje", "millas", "odómetro" = truck mileage.

Rules:
- Today is ${context?.today}. "hoy" = today, "ayer" = yesterday. Default every date to today.
- Customers: match to the closest name in the customer list (voice typos, partial names, different capitalization) and return that exact name. If none matches, use the spoken name and set is_new_customer true.
- If rate, address, material or commission is not said, use that customer's last values from the list and add the field name to "assumed". If there is nothing to use, leave it empty/0 and add it to "assumed".
- "3 viajes a 400" means loads 3, rate 400 (price per load), not a total. If only a total is said, divide by loads.
- One invoice per customer per job site. Different materials or rates for the same customer = separate invoices.
- Expenses: truck "" unless a truck is named. Numbers spoken like "mil cien" = 1100.
- Payments: who paid, how much and how (transfer/zelle = bank_transfer, cheque = check, efectivo = cash). Put check numbers in reference.
- Mileage: the truck name from the trucks list (default the first truck) and the odometer number.
- Anything you could not place goes in not_understood (in Spanish), otherwise "".`

    const response = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 8000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system,
      messages: [{
        role: 'user',
        content: `CUSTOMERS (name | last address | last rate | last commission % | last material):\n${context?.customers || '(none)'}\n\nMATERIALS: ${context?.materials || ''}\nTRUCKS: ${context?.trucks || 'Truck 1'}\n\nUPDATE:\n${text}`,
      }],
    })

    if (response.stop_reason === 'refusal') return NextResponse.json({ error: 'No se pudo procesar ese texto' }, { status: 422 })
    const block = response.content.find((b) => b.type === 'text')
    if (!block || block.type !== 'text') return NextResponse.json({ error: 'No se entendió el update' }, { status: 500 })
    return NextResponse.json(JSON.parse(block.text))
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
