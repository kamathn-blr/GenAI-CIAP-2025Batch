const store = globalThis.__feedbackStore || (globalThis.__feedbackStore = { issues: [], nextId: 1 });
function json(res,status,body){res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');return res.status(status).json(body)}
function method(req,res,allowed){res.setHeader('Allow',allowed.join(', '));return json(res,405,{error:'Method not allowed',allowed})}
function requireAuth(req,res){const supplied=(req.headers.authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];const keys=(process.env.EXTERNAL_API_KEYS||'').split(',').map(x=>x.trim()).filter(Boolean);if(supplied&&keys.some(k=>k.length>=24&&k===supplied))return true;json(res,401,{error:'Unauthorized',message:'Send a valid API key as Authorization: Bearer <key>.'});return false}
function body(req){return req.body&&typeof req.body==='object'?req.body:{}}
function validText(v,max){return typeof v==='string'&&v.trim().length>0&&v.trim().length<=max}
async function notify(event,data){const urls=(process.env.WEBHOOK_URLS||'').split(',').map(x=>x.trim()).filter(Boolean);await Promise.allSettled(urls.map(async url=>{const parsed=new URL(url);if(process.env.NODE_ENV==='production'&&parsed.protocol!=='https:')return;await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Webhook-Event':event},body:JSON.stringify({event,createdAt:new Date().toISOString(),data}),signal:AbortSignal.timeout(4000)})}))}
module.exports={store,json,method,requireAuth,body,validText,notify};
