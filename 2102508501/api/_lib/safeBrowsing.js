async function checkSafeBrowsing(urls, fetcher = fetch) {
  if (!process.env.SAFE_BROWSING_API_KEY) return { checked: false, flagged: false, threats: [] };
  try { const response = await fetcher(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${process.env.SAFE_BROWSING_API_KEY}`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({client:{clientId:'phishguard-ai',clientVersion:'1.0'},threatInfo:{threatTypes:['MALWARE','SOCIAL_ENGINEERING','UNWANTED_SOFTWARE','POTENTIALLY_HARMFUL_APPLICATION'],platformTypes:['ANY_PLATFORM'],threatEntryTypes:['URL'],threatEntries:urls.slice(0,10).map((url)=>({url}))}}), signal:AbortSignal.timeout(5000) }); const data=await response.json(); const threats=(data.matches||[]).map((m)=>({url:m.threat?.url,type:m.threatType})); return {checked:true,flagged:threats.length>0,threats}; } catch (_) { return {checked:false,flagged:false,threats:[]}; }
}
module.exports={checkSafeBrowsing};
