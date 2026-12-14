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
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'url', url: imageUrl },
          },
          {
            type: 'text',
            text: 'Extract all information from this Bill of Lading. Rules: "date" is the date of the ticket/bill written on the document, always formatted as YYYY-MM-DD (if the year is written with 2 digits, assume 20XX; dates are US month/day order). "commodity" is the material hauled (e.g. Dirt, Gravel, Asphalt, Concrete, Base). Leave a field empty if it is not on the document. Return ONLY a JSON object with these fields (no markdown, no explanation): {"bill_no":"","date":"YYYY-MM-DD","principal_carrier_name":"","underlying_carrier":"","job_no":"","truck_no":"","trailer_no":"","broker_no":"","ca_no":"","shipper":"","shipper_address":"","receiver":"","receiver_address":"","point_of_origin":"","point_of_destination":"","equipment_type":"","billing_method":"","rate":0,"total_charges":0,"loads":[{"row_number":1,"tag_no":"","weight":"","commodity":"","loading_arrive":"","loading_depart":"","unloading_arrive":"","unloading_depart":"","standby_time":"","breakdown_reason":""}]}',
          },
        ],
      }],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) return NextResponse.json({ error: 'Could not read the image' }, { status: 500 })
    return NextResponse.json(JSON.parse(jsonMatch[0]))
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
