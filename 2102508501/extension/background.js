import { analyze, verdictMeta } from './lib/api.js';

// This function is serialized into the page: it cannot use service-worker variables.
function renderToast(data) {
  document.getElementById('__phishguard_toast__')?.remove();
  const host = document.createElement('div'); host.id = '__phishguard_toast__';
  host.style.cssText = 'position:fixed;top:20px;right:20px;width:340px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  const card = document.createElement('div');
  card.style.cssText = `font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:${data.bg};color:${data.color};border:1px solid ${data.border || data.color};border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:14px 16px;line-height:1.4;`;
  const top = document.createElement('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:12px;font-weight:700;';
  const title = document.createElement('span'); title.textContent = data.title;
  const close = document.createElement('button'); close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', 'Close PhishGuard result');
  close.style.cssText = 'border:0;background:transparent;color:inherit;font-size:20px;line-height:16px;cursor:pointer;'; close.onclick = () => host.remove();
  top.append(title, close); card.append(top);
  if (data.score !== undefined) { const score = document.createElement('div'); score.style.cssText = 'font-size:18px;font-weight:700;margin-top:6px;'; score.textContent = `${data.score} / 100`; card.append(score); }
  if (data.message) { const message = document.createElement('div'); message.style.cssText = 'margin-top:6px;font-size:13px;'; message.textContent = data.message; card.append(message); }
  root.append(card); document.documentElement.append(host);
  if (data.dismiss) setTimeout(() => host.remove(), data.dismiss);
}

async function toast(tabId, data) {
  console.log('PhishGuard toast:', data.title);
  await chrome.scripting.executeScript({ target: { tabId }, func: renderToast, args: [data] });
}
async function notify(title, message) {
  try { await chrome.notifications.create(`phishguard-${Date.now()}`, { type: 'basic', iconUrl: 'icons/icon128.png', title, message }); }
  catch (err) { console.error('PhishGuard notification fallback failed:', err); }
}
async function setBadge(tabId, meta) {
  if (!tabId) return;
  try { await chrome.action.setBadgeText({ tabId, text: meta.badge }); await chrome.action.setBadgeBackgroundColor({ tabId, color: meta.color }); }
  catch (err) { console.error('PhishGuard badge failed:', err); }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'check-link', title: 'Check link with PhishGuard', contexts: ['link'] });
  chrome.contextMenus.create({ id: 'check-text', title: 'Check selected text with PhishGuard', contexts: ['selection'] });
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const tabId = tab?.id; let toastAvailable = Boolean(tabId);
  try {
    console.log('PhishGuard context-menu check started:', info.menuItemId);
    if (tabId) try { await toast(tabId, { title: 'Checking with PhishGuard...', message: 'Analyzing for phishing signals.', color: '#1f5fe6', bg: '#e8f0fe' }); }
    catch (err) { toastAvailable = false; console.error('PhishGuard checking toast failed:', err); }
    const type = info.menuItemId === 'check-link' ? 'url' : 'message';
    console.log('PhishGuard calling analysis API');
    const data = await analyze(type === 'url' ? info.linkUrl : info.selectionText, type);
    const meta = verdictMeta(data.result.verdict), score = Math.max(0, Math.min(100, Number(data.result.score) || 0));
    console.log('PhishGuard analysis complete:', meta.label);
    await setBadge(tabId, meta);
    const message = data.result.reasons?.[0] || data.result.advice || 'Analysis complete.';
    try { if (!toastAvailable) throw new Error('Page injection unavailable'); await toast(tabId, { title: meta.label, score, message, color: meta.color, bg: meta.bg, dismiss: 8000 }); }
    catch (err) { console.error('PhishGuard result toast failed:', err); await notify(`PhishGuard: ${meta.label} (${score}/100)`, message); }
  } catch (err) {
    console.error('PhishGuard context-menu flow failed:', err);
    const message = err.message || 'Could not complete the check.';
    try { if (!toastAvailable) throw new Error('Page injection unavailable'); await toast(tabId, { title: 'PhishGuard error', message, color: '#c52626', bg: '#fdecec', dismiss: 8000 }); }
    catch (toastError) { console.error('PhishGuard error toast failed:', toastError); await notify('PhishGuard error', message); }
  }
});
