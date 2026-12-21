import { NextRequest, NextResponse } from 'next/server';
import { createPlan } from '@/lib/planner';
import { requireApiKey } from '@/lib/auth';
export async function POST(request: NextRequest) {
  const denied = requireApiKey(request); if (denied) return denied;
  try { const body = await request.json(); const origin = String(body.origin||'').trim(), destination = String(body.destination||'').trim();
    if (!origin || !destination) return NextResponse.json({error:'origin and destination are required'},{status:400});
    if (origin.length>100 || destination.length>100) return NextResponse.json({error:'Location fields are limited to 100 characters'},{status:422});
    return NextResponse.json(await createPlan({origin,destination,preference:body.preference,passengers:body.passengers}),{status:200});
  } catch { return NextResponse.json({error:'Malformed JSON'},{status:400}); }
}
