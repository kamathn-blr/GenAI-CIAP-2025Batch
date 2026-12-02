const { parseHost, normalizeHomoglyphs } = require('./domain');
const { BRANDS, isOfficial, isTrusted } = require('./brands');
const TLDS = new Set(['xyz','top','tk','ml','ga','cf','gq','click','zip']);
const URLS = /https?:\/\/[^\s<>"']+|(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}(?:\/[^\s<>"']*)?/gi;
const risk = new Set(['login','secure','verify','account','update','support','signin','wallet','billing','pay']);
function distance(a,b) { const row=Array.from({length:b.length+1},(_,i)=>i); for(let i=1;i<=a.length;i+=1){let p=row[0];row[0]=i;for(let j=1;j<=b.length;j+=1){const s=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=s;}} return row[b.length]; }
function checkUrl(input) {
  const findings=[]; const urls=String(input||'').match(URLS)||[];
  urls.forEach((raw) => { try {
    const text=raw.replace(/[),.!?;:]+$/,''), info=parseHost(text), url=new URL(/^https?:/i.test(text)?text:`https://${text}`), trusted=isTrusted(info.registeredDomain), add=(rule,severity,detail)=>findings.push({rule,severity,detail});
    if (!info.host) return;
    if (trusted) add('trusted_domain','info',`Trusted registered domain: ${info.registeredDomain}`);
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(info.host)) add('ip_address_host','high',`URL uses an IP address host: ${info.host}`);
    if (TLDS.has(info.tld.split('.').at(-1))) add('suspicious_tld','medium',`URL uses the .${info.tld} top-level domain`);
    if (text.length>100) add('long_url','low','URL is longer than 100 characters');
    if (text.includes('@')) add('at_symbol','high','URL contains @, which can hide the real destination');
    if (/^http:/i.test(text) && !trusted) add('no_https','medium','URL does not use HTTPS');
    if (info.host.split('.').length>4) add('many_subdomains','low','Host has more than 4 labels');
    if (info.host.includes('xn--')) add('punycode',/[^\x00-\x7f]/.test(info.host)?'high':'medium','Host contains punycode (xn--)');
    Object.entries(BRANDS).forEach(([brand]) => {
      if (isOfficial(brand,info.registeredDomain)) return;
      const normal=normalizeHomoglyphs(info.label), tokens=info.label.split('-'), brandInSub=info.host.split('.').slice(0,-info.registeredDomain.split('.').length).join('.').includes(brand) || url.pathname.toLowerCase().includes(brand);
      if (brandInSub) add('brand_in_subdomain','high',`${brand} appears outside its official domain`);
      if (normal===brand || (tokens.some((token)=>normalizeHomoglyphs(token)===brand)&&tokens.some((token)=>risk.has(token))) || (brand.length>=6&&distance(normal,brand)<=1)) add('lookalike_domain','high',`Registered domain looks like ${brand}`);
    });
  } catch (_) {} });
  return findings;
}
module.exports={checkUrl};
