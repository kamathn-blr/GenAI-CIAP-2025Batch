const MULTI = new Set(['co.uk','org.uk','ac.uk','gov.uk','com.au','net.au','co.in','org.in','net.in','ac.in','gov.in','edu.in','co.jp','com.br','co.nz','co.za','com.cn','com.sg','com.mx']);
function parseHost(input) {
  try {
    const text = String(input || '').trim(); const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text.split(/\s/)[0]}`);
    const host = url.hostname.toLowerCase(); if (/^\d+(\.\d+){3}$/.test(host)) return { host, registeredDomain: host, label: host, tld: '' };
    const parts = host.split('.'), suffix = MULTI.has(parts.slice(-2).join('.')) ? parts.slice(-2).join('.') : parts.at(-1);
    const count = suffix.split('.').length, label = parts.at(-count - 1) || parts[0];
    return { host, registeredDomain: parts.slice(-count - 1).join('.'), label, tld: suffix };
  } catch (_) { return { host: '', registeredDomain: '', label: '', tld: '' }; }
}
function normalizeHomoglyphs(value) { return String(value || '').toLowerCase().replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[01534@]/g, (c) => ({ '0':'o','1':'l','5':'s','3':'e','4':'a','@':'a' })[c]).replace(/[-_]/g, '').replace(/\d+/g, ''); }
function detectType(input, requested = 'auto') { const text = String(input || '').trim(), one = !/\s/.test(text), parsed = parseHost(text); let type = one && parsed.host && /^[\w.-]+(?:\/[^\s]*)?$/.test(text.replace(/^https?:\/\//, '')) ? 'url' : 'message'; if (requested === 'url' && text.split(/\s+/).length < 3) type = 'url'; if (requested === 'message' && one && parsed.host) type = 'url'; return { type, adjusted: requested !== 'auto' && type !== requested }; }
module.exports = { parseHost, normalizeHomoglyphs, detectType };
