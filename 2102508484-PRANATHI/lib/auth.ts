import { NextRequest, NextResponse } from 'next/server';
export function requireApiKey(request: NextRequest) {
  const expected = process.env.WAYORA_API_KEY;
  const supplied = request.headers.get('x-api-key');
  if (!expected || expected === 'change_this_to_a_long_random_secret') return NextResponse.json({ error:'API authentication is not configured on this server.' }, { status:503 });
  if (!supplied || supplied !== expected) return NextResponse.json({ error:'Unauthorized. Provide a valid X-API-Key header.' }, { status:401 });
  return null;
}
