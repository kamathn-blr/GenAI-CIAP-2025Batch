import { NextRequest, NextResponse } from 'next/server';
import { createPlan } from '@/lib/planner';
export const runtime = 'nodejs';
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const origin = typeof body.origin === 'string' ? body.origin.trim() : '';
    const destination = typeof body.destination === 'string' ? body.destination.trim() : '';
    if (!origin || !destination) return NextResponse.json({error:'Origin and destination are required.'},{status:400});
    if (origin.length > 100 || destination.length > 100) return NextResponse.json({error:'Locations must be 100 characters or fewer.'},{status:400});
    const plan = await createPlan({origin,destination,preference:['balanced','cheapest','fastest'].includes(body.preference) ? body.preference : 'balanced',passengers:Math.max(1,Math.min(8,Number(body.passengers)||1))});
    return NextResponse.json(plan,{status:200});
  } catch { return NextResponse.json({error:'Invalid JSON request body.'},{status:400}); }
}
