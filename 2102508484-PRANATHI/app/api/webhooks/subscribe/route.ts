import { NextRequest, NextResponse } from 'next/server';
import { requireApiKey } from '@/lib/auth';
export async function POST(request: NextRequest) {
  const denied = requireApiKey(request); if (denied) return denied;
  try { const body = await request.json(); const url = new URL(body.url);
    if (url.protocol !== 'https:') return NextResponse.json({error:'Webhook URL must use HTTPS.'},{status:422});
    return NextResponse.json({success:true,message:'Webhook endpoint validated. Configure this URL in your integration to receive plan.created events.',subscription:{url:url.toString(),event:'plan.created',status:'validated',createdAt:new Date().toISOString()}},{status:201});
  } catch { return NextResponse.json({error:'A valid HTTPS url is required.'},{status:400}); }
}
