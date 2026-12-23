import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

export const maxDuration = 60

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const { imageUrl } = await req.json()
    if (!imageUrl) return NextResponse.json({ error: 'No image URL' }, { status: 400 })

    const response = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'url', url: imageUrl },
          },
          {
            type: 'text',
            text: 'First decide if this photo is a receipt, invoice or bill for a purchase or expense. If it is NOT (for example a car dashboard, a person, a street, or too blurry to read), return ONLY {"is_receipt":false,"what_it_is":"short description in Spanish"}. Otherwise extract information from this receipt or invoice and return ONLY a JSON object (no markdown): {"is_receipt":true,"date":"YYYY-MM-DD","description":"short description","amount":0.00,"category":"one of: Dompes (dump/disposal/landfill/dump-site fees or tickets), Fuel (gas/diesel), Materials, Parts, Mechanic, Maintenance, Tires, Insurance, Registration, Tolls, Wash, Permits, Materials, Other"}',
          },
        ],
      }],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) return NextResponse.json({ error: 'Could not read the receipt' }, { status: 500 })
    const data = JSON.parse(jsonMatch[0])
    if (data.is_receipt === false) {
      return NextResponse.json({ error: 'not_receipt', what: data.what_it_is || '' }, { status: 422 })
    }
    const { date, description, amount, category } = data
    return NextResponse.json({ date, description, amount, category })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
