import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { requireApiKey } from '@/lib/auth';
export async function POST(request: NextRequest) {
  const denied = requireApiKey(request); if (denied) return denied;
  try { const body = await request.json(); const url = new URL(body.url); if (url.protocol !== 'https:') return NextResponse.json({error:'HTTPS is required.'},{status:422});
    const event = {id:`evt_${Date.now()}`,type:'plan.created',createdAt:new Date().toISOString(),data:{origin:body.origin||'Central Station',destination:body.destination||'City Centre',message:'Sample RouteSutra webhook event'}};
    const raw = JSON.stringify(event); const signature = process.env.WEBHOOK_SECRET ? createHmac('sha256',process.env.WEBHOOK_SECRET).update(raw).digest('hex') : 'not_configured';
    const result = await fetch(url.toString(),{method:'POST',headers:{'Content-Type':'application/json','X-Wayora-Event':'plan.created','X-Wayora-Signature':signature},body:raw,signal:AbortSignal.timeout(8000)});
    return NextResponse.json({success:result.ok,event,delivery:{status:result.status,ok:result.ok},signatureConfigured:signature!=='not_configured'},{status:result.ok?200:502});
  } catch (error) { return NextResponse.json({error:error instanceof Error?error.message:'Webhook delivery failed'},{status:400}); }
}
