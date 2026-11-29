export type PlanInput = { origin: string; destination: string; preference?: string; passengers?: number };
export type RouteOption = { name: string; duration: string; fare: number; changes: number; emissions: string; steps: string[]; insight: string; bestFor: string };

const cityHints = ['Bengaluru','Hyderabad','Delhi','Mumbai','Chennai','Pune','Kolkata'];
function estimate(origin: string, destination: string, preference = 'balanced'): RouteOption[] {
  const distance = Math.max(4, Math.min(32, (origin.length * 2 + destination.length * 3) % 27 + 5));
  const metro = Math.round(18 + distance * 2.1), bus = Math.round(12 + distance * 1.35), mixed = Math.round(15 + distance * 1.7);
  const options: RouteOption[] = [
    { name:'Metro-first express', duration:`${metro} min`, fare:Math.round(20 + distance * 1.15), changes:1, emissions:'Low', steps:[`Walk to the nearest metro or rapid-transit stop near ${origin}.`,`Take the metro towards the ${destination} corridor.`,`Exit at the closest station and walk or take a short feeder ride.`], insight:'Usually the most predictable option when a metro corridor connects both areas.', bestFor:'Speed & reliability' },
    { name:'Direct bus connection', duration:`${bus} min`, fare:Math.round(8 + distance * .75), changes:0, emissions:'Very low', steps:[`Reach the main bus stop near ${origin}.`,`Board a bus serving the ${destination} direction.`,`Get down at the nearest stop and walk to your destination.`], insight:'A budget-friendly option with fewer transfers; traffic can affect arrival time.', bestFor:'Lowest estimated fare' },
    { name:'Smart mixed-mode', duration:`${mixed} min`, fare:Math.round(14 + distance * .95), changes:2, emissions:'Low', steps:[`Use a feeder bus from ${origin} to a major interchange.`,`Switch to metro or a high-frequency trunk route.`,`Complete the last mile with a short walk or local bus.`], insight:'Balances cost and coverage when one service does not reach the full journey.', bestFor:'Balanced journey' }
  ];
  return preference === 'cheapest' ? [options[1],options[2],options[0]] : preference === 'fastest' ? [options[0],options[2],options[1]] : options;
}

export async function createPlan(input: PlanInput) {
  const base = estimate(input.origin, input.destination, input.preference);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ...fallback(input, base), ai: { provider:'RouteSutra route intelligence', mode:'Demo estimation', note:'Add GEMINI_API_KEY to enable live Gemini-generated travel insights. Fares and timings are illustrative estimates, not live operator data.' } };
  try {
    const prompt = `You are RouteSutra AI, a careful public transport planning assistant. Create a helpful journey explanation for this trip. Origin: ${input.origin}. Destination: ${input.destination}. Preference: ${input.preference || 'balanced'}. Passengers: ${input.passengers || 1}. Context: ${cityHints.join(', ')} are example Indian cities, but do not assume the trip is in one of them. Do not invent live route numbers, schedules, stop names, ticket prices or real-time availability. Treat these candidate options as illustrative estimates only: ${JSON.stringify(base)}. Return ONLY valid JSON with keys: summary (string), localTips (array of 3 short strings), accessibility (string), fareDisclaimer (string), recommendedIndex (integer 0-2), alternatives (array of 2 strings).`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent?key=${key}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.45,responseMimeType:'application/json'}}), cache:'no-store' });
    if (!response.ok) throw new Error(`Gemini returned ${response.status}`);
    const payload = await response.json();
    const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error('Gemini returned an empty response');
    const ai = JSON.parse(raw);
    return { ...fallback(input, base), ai:{provider:'Google Gemini',mode:'AI enhanced',...ai}, generatedAt:new Date().toISOString() };
  } catch (error) {
    return { ...fallback(input, base), ai:{provider:'RouteSutra route intelligence',mode:'Fallback',note:'Gemini could not be reached. Showing illustrative estimates instead.',error:error instanceof Error ? error.message : 'Unknown error'} };
  }
}
function fallback(input: PlanInput, routes: RouteOption[]) { return { success:true, trip:{origin:input.origin,destination:input.destination,passengers:input.passengers || 1}, routes, disclaimer:'RouteSutra AI is a student prototype. Route options, fares and journey times are illustrative estimates and are not live transit information. Confirm details with the official transport operator before travelling.' }; }
