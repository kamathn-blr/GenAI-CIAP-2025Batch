import { getSettings } from './lib/api.js';
const base = document.querySelector('#base'), key = document.querySelector('#key'), status = document.querySelector('#status');
const DEFAULT_BASE = 'https://url-phishing-2.vercel.app';
const say = (text) => { status.textContent = text; };
const load = async () => { const settings = await getSettings(); base.value = settings.apiBase; key.value = settings.apiKey; };
document.querySelector('#show').onclick = () => { key.type = key.type === 'password' ? 'text' : 'password'; };
document.querySelector('#save').onclick = async () => {
  const apiBase = base.value.trim().replace(/\/$/, '');
  try { if (apiBase !== DEFAULT_BASE && !(await chrome.permissions.contains({ origins: [`${apiBase}/*`] }))) { const ok = await chrome.permissions.request({ origins: [`${apiBase}/*`] }); if (!ok) return say('Permission is needed to contact this API origin.'); } await chrome.storage.local.set({ apiBase, apiKey: key.value.trim() }); say('Settings saved.'); } catch (_) { say('Enter a valid HTTPS API base URL.'); }
};
document.querySelector('#test').onclick = async () => { try { const response = await fetch(`${base.value.trim().replace(/\/$/, '')}/api/me`, { headers: { 'x-api-key': key.value.trim() } }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Connection failed'); say(`Connected as ${data.client} (limit ${data.limit_per_minute} per minute)`); } catch (err) { say(err.message); } };
load();
