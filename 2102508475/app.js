let state = { contributions: [], hackathons: [], webhooks: [] };
let authenticated = false;
let currentUser = null;
let authMode = 'login';
let isLoadingData = false;
let loadError = '';
let currentForm = 'contribution';
let editing = null;
let pendingDelete = null;
let detailTarget = null;
let toastTimer;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (s = '') => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({ error: 'Unexpected server response' }));
  if (response.status === 401 && url.startsWith('/api/app/')) {
    setAuthUi(false);
    state = { contributions: [], hackathons: [], webhooks: [] };
    render();
    $('#loginError').textContent = 'Your session expired. Please sign in again.';
    if (!$('#loginDialog').open) $('#loginDialog').showModal();
  }
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

function updateBanner() {
  const banner = $('#workspaceBanner');
  const text = $('#workspaceBannerText');
  const retry = $('#retryLoadButton');
  if (loadError) {
    banner.classList.remove('hidden');
    banner.classList.add('error');
    text.textContent = loadError;
    retry.classList.remove('hidden');
  } else if (isLoadingData) {
    banner.classList.remove('hidden', 'error');
    text.textContent = 'Loading your shared workspace records from Upstash Redis…';
    retry.classList.add('hidden');
  } else {
    banner.classList.add('hidden');
    banner.classList.remove('error');
    retry.classList.add('hidden');
  }
}

async function loadSharedData() {
  isLoadingData = true;
  loadError = '';
  updateBanner();
  render();
  try {
    const body = await requestJson('/api/app/data');
    state = {
      contributions: Array.isArray(body.contributions) ? body.contributions : [],
      hackathons: Array.isArray(body.hackathons) ? body.hackathons : [],
      webhooks: Array.isArray(body.webhooks) ? body.webhooks : []
    };
  } catch (error) {
    loadError = `Could not load workspace records: ${error.message}`;
    showToast(error.message);
  } finally {
    isLoadingData = false;
    updateBanner();
    render();
  }
}

async function checkHealth() {
  const label = $('#workspaceConnectionLabel');
  const list = $('#workspaceHealthList');
  try {
    const data = await requestJson('/api/health');
    const checks = data.checks || {};
    const ready = checks.storageConfigured && checks.aiConfigured && checks.authConfigured;
    label.textContent = ready ? 'Redis & Gemini ready' : 'Setup incomplete';
    if (list) {
      const items = [
        ['Shared storage (Upstash Redis)', checks.storageConfigured, 'Persistent database for browser & API'],
        ['GenAI integration (Gemini)', checks.aiConfigured, 'Server-side AI suggestions'],
        ['Workspace session auth', checks.authConfigured, 'Password & signed session cookie'],
        ['External API keys', checks.apiKeysConfigured, 'X-API-Key protection for /api/v1/*'],
        ['Signed webhooks', checks.webhookConfigured, 'HMAC-SHA256 verification on /api/webhooks/updates'],
        ['Email reset codes', checks.emailConfigured, 'Resend API for 6-digit password reset codes']
      ];
      list.innerHTML = items.map(([name, ok, desc]) => `
        <div class="health-item">
          <div><b>${escapeHtml(name)}</b><span>${escapeHtml(desc)}</span></div>
          <span class="health-badge ${ok ? '' : 'warn'}">${ok ? 'Configured' : 'Needs env'}</span>
        </div>
      `).join('');
    }
  } catch {
    label.textContent = 'Offline or unreachable';
  }
}

function fmtDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!value) return 'Date not set';
  const d = new Date(`${value}T12:00:00`);
  return Number.isNaN(+d) ? 'Date not set' : new Intl.DateTimeFormat(undefined, options).format(d);
}

function fmtTimestamp(value) {
  if (!value) return 'Not available';
  const d = new Date(value);
  return Number.isNaN(+d) ? 'Not available' : new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
  }).format(d);
}

function weekStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function initials(value = '?') {
  const parts = value.trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
  return escapeHtml(parts || '?');
}

function statusClass(value = '') {
  return value.toLowerCase().replace(/[^a-z]+/g, '-');
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function empty(title, description, symbol = '✳') {
  return `<div class="empty-state"><div class="empty-symbol">${symbol}</div><b>${escapeHtml(title)}</b><p>${escapeHtml(description)}</p></div>`;
}

function renderProgress(contributions, hacks) {
  const totalC = contributions.length;
  const merged = contributions.filter(x => x.status === 'Merged').length;
  const submitted = contributions.filter(x => x.status === 'Submitted').length;
  const active = contributions.filter(x => x.status === 'In progress').length;
  const planned = contributions.filter(x => x.status === 'Planned').length;
  const mergePct = totalC ? Math.round((merged / totalC) * 100) : 0;

  $('#contributionMergeRate').textContent = `${mergePct}% merged`;
  $('#contributionProgressTrack').setAttribute('aria-valuenow', String(mergePct));
  const pct = count => (totalC ? `${(count / totalC) * 100}%` : '0%');
  $('#segMerged').style.width = pct(merged);
  $('#segSubmitted').style.width = pct(submitted);
  $('#segActive').style.width = pct(active);
  $('#segPlanned').style.width = pct(planned);
  $('#contributionLegend').innerHTML = `
    <span><i class="dot-merged"></i> ${merged} merged</span>
    <span><i class="dot-submitted"></i> ${submitted} submitted</span>
    <span><i class="dot-active"></i> ${active} in progress</span>
    <span><i class="dot-planned"></i> ${planned} planned</span>
  `;

  const breakdownEl = $('#contributionTypeBreakdown');
  if (breakdownEl) {
    const types = ['Pull request', 'Issue', 'Documentation', 'Other'];
    breakdownEl.innerHTML = types
      .map(t => `<span class="type-chip">${escapeHtml(t)}: ${contributions.filter(x => x.type === t).length}</span>`)
      .join('');
  }

  const totalH = hacks.length;
  const readyH = hacks.filter(x => ['Registered', 'Building', 'Submitted', 'Completed'].includes(x.status)).length;
  const interestedH = Math.max(0, totalH - readyH);
  const readyPct = totalH ? Math.round((readyH / totalH) * 100) : 0;
  $('#hackathonProgressTrack').setAttribute('aria-valuenow', String(readyPct));
  $('#hackSegReady').style.width = `${readyPct}%`;
  $('#hackathonLegend').innerHTML = `
    <span><i class="dot-submitted"></i> ${readyH} active or submitted</span>
    <span><i class="dot-planned"></i> ${interestedH} interested</span>
  `;

  const today = new Date().toISOString().slice(0, 10);
  const nextHack = hacks.find(x => x.date && x.date >= today);
  if (nextHack) {
    const days = Math.round((new Date(`${nextHack.date}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000);
    $('#hackathonCountdown').textContent = days === 0 ? 'Event today' : `Next in ${days}d`;
  } else {
    $('#hackathonCountdown').textContent = 'No upcoming dates';
  }
}

function renderWebhooksList() {
  const list = $('#webhookEventsList');
  if (!list) return;
  const events = state.webhooks || [];
  $('#notificationDot').classList.toggle('hidden', events.length === 0);
  if (!events.length) {
    list.innerHTML = empty('No webhook events yet', 'Send a signed POST to /api/webhooks/updates or run the signed test event above.', '✦');
    return;
  }
  list.innerHTML = events.map(ev => `
    <div class="webhook-item">
      <div>
        <b>${escapeHtml(ev.type || 'event')} <small>(${escapeHtml(ev.direction || 'incoming')})</small></b>
        <span>${escapeHtml(ev.summary || `Source: ${ev.source || 'external'}`)} · ${escapeHtml(fmtTimestamp(ev.receivedAt))}</span>
      </div>
      <span class="status-pill ${ev.status === 'accepted' || ev.status === 'delivered' ? '' : 'submitted'}">${escapeHtml(ev.status || 'accepted')}</span>
    </div>
  `).join('');
}

function render() {
  const contributions = [...state.contributions].sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
  const hacks = [...state.hackathons].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  $('#contributionNavCount').textContent = contributions.length;
  $('#hackathonNavCount').textContent = hacks.length;
  $('#statContributions').textContent = contributions.length;
  $('#statHackathons').textContent = hacks.length;

  const week = weekStart();
  const weekMoves = contributions.filter(x => {
    const ref = x.date ? new Date(`${x.date}T12:00:00`) : new Date(x.createdAt || 0);
    return ref >= week;
  }).length;
  $('#statWeek').innerHTML = `${weekMoves}<span class="stat-suffix"> ${weekMoves === 1 ? 'move' : 'moves'}</span>`;
  $('#statWeekFoot').textContent = weekMoves >= 3 ? 'Weekly target of 3 reached' : `${Math.max(0, 3 - weekMoves)} more to hit a 3-move week`;
  $('#statContributionFoot').textContent = contributions.length
    ? `${contributions.filter(x => x.status === 'Merged').length} merged so far`
    : 'Start with your first contribution';
  $('#statHackathonFoot').textContent = hacks.length
    ? `${hacks.filter(x => ['Registered', 'Building'].includes(x.status)).length} in motion`
    : 'Find an event to join';

  renderProgress(contributions, hacks);
  renderWebhooksList();

  if (isLoadingData && !contributions.length && !hacks.length) {
    $('#recentActivity').innerHTML = empty('Loading activity…', 'Fetching shared records from Upstash Redis.', '⌘');
    $('#upcomingEvents').innerHTML = empty('Loading events…', 'Checking upcoming hackathons.', '✳');
  } else {
    $('#recentActivity').innerHTML = contributions.length
      ? contributions.slice(0, 4).map(x => `
        <button type="button" class="activity-row-btn" data-view-record="contribution:${escapeHtml(x.id)}">
          <div class="row-icon ${x.type === 'Issue' ? 'issue' : ''}" aria-hidden="true">${x.type === 'Issue' ? '◎' : '⌘'}</div>
          <div class="row-copy">
            <b>${escapeHtml(x.title)}</b>
            <span>${escapeHtml(x.project)} · ${fmtDate(x.date, { month: 'short', day: 'numeric' })}</span>
          </div>
          <span class="status-pill ${statusClass(x.status)}">${escapeHtml(x.status)}</span>
        </button>
      `).join('')
      : empty('Your journey starts here', 'Log an open-source contribution to see it here.', '⌘');

    const today = new Date().toISOString().slice(0, 10);
    const upcoming = hacks.filter(x => x.date && x.date >= today).slice(0, 3);
    $('#upcomingEvents').innerHTML = upcoming.length
      ? upcoming.map(x => {
        const d = new Date(`${x.date}T12:00:00`);
        return `
          <button type="button" class="event-row-btn" data-view-record="hackathon:${escapeHtml(x.id)}">
            <div class="date-tile"><span>${new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d)}</span><b>${d.getDate()}</b></div>
            <div class="event-copy">
              <b>${escapeHtml(x.name)}</b>
              <span>${escapeHtml(x.status)}${x.idea ? ` · ${escapeHtml(x.idea)}` : ''}</span>
            </div>
            <span class="event-arrow" aria-hidden="true">↗</span>
          </button>
        `;
      }).join('')
      : empty('Room for your next big idea', 'Add a hackathon and keep the date in view.', '✳');
  }

  const cq = $('#contributionSearch').value.trim().toLowerCase();
  const cStatus = $('#contributionStatusFilter').value;
  const cType = $('#contributionTypeFilter').value;
  $('#clearContributionFilters').classList.toggle('hidden', !cq && !cStatus && !cType);

  const filtered = contributions.filter(x => {
    if (cStatus && x.status !== cStatus) return false;
    if (cType && x.type !== cType) return false;
    if (cq && !`${x.project} ${x.title} ${x.type} ${x.status}`.toLowerCase().includes(cq)) return false;
    return true;
  });
  $('#contributionCount').textContent = `${filtered.length} ${filtered.length === 1 ? 'contribution' : 'contributions'}`;
  const contribStatuses = ['Planned', 'In progress', 'Submitted', 'Merged'];
  $('#contributionList').innerHTML = filtered.length
    ? filtered.map(x => `
      <article class="record-row">
        <div class="record-project">
          <div class="project-mark">${initials(x.project)}</div>
          <div class="record-main">
            <b>${escapeHtml(x.project)}</b>
            <span>${escapeHtml(x.type)} · ${fmtDate(x.date)}</span>
          </div>
        </div>
        <div class="record-main">
          <b>${escapeHtml(x.title)}</b>
          <span>${x.url ? `<a href="${escapeHtml(x.url)}" target="_blank" rel="noopener noreferrer">Open link ↗</a>` : 'No link added'}</span>
        </div>
        <select class="status-select ${statusClass(x.status)}" data-quick-status="contribution:${escapeHtml(x.id)}" aria-label="Change status for ${escapeHtml(x.title)}">
          ${contribStatuses.map(s => `<option value="${escapeHtml(s)}"${x.status === s ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}
        </select>
        <div class="row-actions">
          <button type="button" data-view-record="contribution:${escapeHtml(x.id)}">View</button>
          <button type="button" data-edit="contribution:${escapeHtml(x.id)}">Edit</button>
          <button type="button" class="delete-btn" data-delete="contribution:${escapeHtml(x.id)}">Delete</button>
        </div>
      </article>
    `).join('')
    : empty(
      cq || cStatus || cType ? 'No matching contributions' : 'No contributions yet',
      cq || cStatus || cType ? 'Try clearing or adjusting your search filters.' : 'Log an issue, pull request, or documentation change to get started.',
      '⌘'
    );

  const hq = $('#hackathonSearch').value.trim().toLowerCase();
  const hStatus = $('#hackathonStatusFilter').value;
  $('#clearHackathonFilters').classList.toggle('hidden', !hq && !hStatus);

  const hackFiltered = hacks.filter(x => {
    if (hStatus && x.status !== hStatus) return false;
    if (hq && !`${x.name} ${x.idea || ''} ${x.status}`.toLowerCase().includes(hq)) return false;
    return true;
  });
  const hackStatuses = ['Interested', 'Registered', 'Building', 'Submitted', 'Completed'];
  const todayIso = new Date().toISOString().slice(0, 10);
  const countdownTag = dateStr => {
    if (!dateStr) return '';
    const diff = Math.round((new Date(`${dateStr}T12:00:00`) - new Date(`${todayIso}T12:00:00`)) / 86400000);
    if (diff === 0) return '<span class="countdown-pill soon">Today</span>';
    if (diff > 0 && diff <= 7) return `<span class="countdown-pill soon">In ${diff}d</span>`;
    if (diff > 7) return `<span class="countdown-pill">In ${diff}d</span>`;
    return '<span class="countdown-pill past">Past</span>';
  };
  $('#hackathonCount').textContent = `${hackFiltered.length} ${hackFiltered.length === 1 ? 'hackathon' : 'hackathons'}`;
  $('#hackathonList').innerHTML = hackFiltered.length
    ? hackFiltered.map(x => `
      <article class="hack-card">
        <div class="hack-card-top">
          <span class="hack-symbol" aria-hidden="true">✳</span>
          <div class="hack-badges">
            ${countdownTag(x.date)}
            <select class="status-select ${statusClass(x.status)}" data-quick-status="hackathon:${escapeHtml(x.id)}" aria-label="Change status for ${escapeHtml(x.name)}">
              ${hackStatuses.map(s => `<option value="${escapeHtml(s)}"${x.status === s ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}
            </select>
          </div>
        </div>
        <h3>${escapeHtml(x.name)}</h3>
        <p>${escapeHtml(x.idea || 'No project idea added yet.')}</p>
        <div class="hack-meta">
          <span class="hack-date">${fmtDate(x.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          <div class="row-actions">
            ${x.url ? `<a href="${escapeHtml(x.url)}" target="_blank" rel="noopener noreferrer" class="button-link">Event ↗</a>` : ''}
            <button type="button" data-view-record="hackathon:${escapeHtml(x.id)}">View</button>
            <button type="button" data-edit="hackathon:${escapeHtml(x.id)}">Edit</button>
            <button type="button" class="delete-btn" data-delete="hackathon:${escapeHtml(x.id)}">Delete</button>
          </div>
        </div>
      </article>
    `).join('')
    : empty(
      hq || hStatus ? 'No matching hackathons' : 'No hackathons yet',
      hq || hStatus ? 'Try clearing or adjusting your search filters.' : 'Add an event you’re interested in and sketch out an idea.',
      '✳'
    );

  const count = contributions.length + hacks.length;
  $('#todayLabel').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date());
  document.title = `Contributor Hub${count ? ` · ${count} tracked` : ' — make your next move'}`;
}

function showView(name) {
  $$('.view').forEach(v => v.classList.toggle('active-view', v.id === `${name}View`));
  $$('.nav-link').forEach(v => {
    const active = v.dataset.view === name;
    v.classList.toggle('active', active);
    if (active) v.setAttribute('aria-current', 'page');
    else v.removeAttribute('aria-current');
  });
  $('#breadcrumbCurrent').textContent = name === 'overview' ? 'Overview' : name === 'contributions' ? 'Contributions' : 'Hackathons';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openForm(kind, id = null, prefill = null) {
  currentForm = kind;
  editing = id;
  $('#entryError').textContent = '';

  const cFields = $('#contributionFields');
  const hFields = $('#hackathonFields');
  cFields.classList.toggle('hidden', kind !== 'contribution');
  hFields.classList.toggle('hidden', kind !== 'hackathon');
  cFields.disabled = kind !== 'contribution';
  hFields.disabled = kind !== 'hackathon';

  $('#formTitle').textContent = id
    ? (kind === 'contribution' ? 'Edit contribution' : 'Edit hackathon')
    : (kind === 'contribution' ? 'Log a contribution' : 'Add a hackathon');
  $('#formKicker').textContent = kind === 'contribution' ? 'OPEN-SOURCE CONTRIBUTION' : 'HACKATHON PLAN';

  const form = $('#entryForm');
  form.reset();
  const activeFieldset = kind === 'contribution' ? cFields : hFields;
  const record = id ? state[kind === 'contribution' ? 'contributions' : 'hackathons'].find(x => x.id === id) : null;
  const values = record || prefill;
  if (values) {
    for (const [key, value] of Object.entries(values)) {
      const input = activeFieldset.elements[key];
      if (input && value) input.value = value;
    }
  } else {
    const today = new Date().toISOString().slice(0, 10);
    if (activeFieldset.elements.date) activeFieldset.elements.date.value = today;
  }
  $('#entryDialog').showModal();
}

function openDetail(kind, id) {
  const list = kind === 'contribution' ? 'contributions' : 'hackathons';
  const record = state[list].find(x => x.id === id);
  if (!record) return;
  detailTarget = { kind, id };
  $('#detailKicker').textContent = kind === 'contribution' ? 'CONTRIBUTION RECORD' : 'HACKATHON EVENT';
  $('#detailTitle').textContent = kind === 'contribution' ? record.title : record.name;

  const rows = kind === 'contribution'
    ? [
      ['Project / repo', record.project],
      ['Type', record.type],
      ['Status', record.status],
      ['Date', fmtDate(record.date)],
      ['Link', record.url ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(record.url)}</a>` : 'Not provided'],
      ['Last updated', fmtTimestamp(record.updatedAt || record.createdAt)]
    ]
    : [
      ['Status', record.status],
      ['Date / deadline', fmtDate(record.date)],
      ['Idea / theme', record.idea || 'Not provided'],
      ['Event link', record.url ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(record.url)}</a>` : 'Not provided'],
      ['Created', fmtTimestamp(record.createdAt)],
      ['Last updated', fmtTimestamp(record.updatedAt || record.createdAt)]
    ];

  $('#detailBody').innerHTML = `
    <div class="detail-grid">
      ${rows.map(([label, val], idx) => `
        <div class="detail-item">
          <span>${escapeHtml(label)}</span>
          ${idx === 4 && record.url && kind === 'contribution' ? val : idx === 3 && record.url && kind === 'hackathon' ? val : `<b>${escapeHtml(val)}</b>`}
        </div>
      `).join('')}
    </div>
  `;
  $('#detailDialog').showModal();
}

function openDeleteConfirm(kind, id) {
  const list = kind === 'contribution' ? 'contributions' : 'hackathons';
  const record = state[list].find(x => x.id === id);
  if (!record) return;
  pendingDelete = { kind, id };
  $('#confirmError').textContent = '';
  const label = kind === 'contribution' ? `${record.project}: ${record.title}` : record.name;
  $('#confirmMessage').textContent = `Remove "${label}" from your shared workspace? This cannot be undone.`;
  $('#confirmDialog').showModal();
}

$('#entryForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('#entryError').textContent = '';
  const saveButton = $('#saveEntryButton');
  const data = new FormData(e.currentTarget);
  const list = currentForm === 'contribution' ? 'contributions' : 'hackathons';
  const values = currentForm === 'contribution'
    ? {
      project: String(data.get('project') || '').trim(),
      title: String(data.get('title') || '').trim(),
      type: String(data.get('type') || 'Other'),
      status: String(data.get('status') || 'Planned'),
      date: String(data.get('date') || ''),
      url: String(data.get('url') || '').trim()
    }
    : {
      name: String(data.get('name') || '').trim(),
      date: String(data.get('date') || ''),
      status: String(data.get('status') || 'Interested'),
      idea: String(data.get('idea') || '').trim(),
      url: String(data.get('url') || '').trim()
    };

  saveButton.disabled = true;
  saveButton.textContent = 'Saving…';
  try {
    const endpoint = `/api/app/${list}${editing ? `/${encodeURIComponent(editing)}` : ''}`;
    const result = await requestJson(endpoint, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(values) });
    if (editing) {
      const i = state[list].findIndex(x => x.id === editing);
      if (i >= 0) state[list][i] = result.item;
    } else {
      state[list].unshift(result.item);
    }
    render();
    $('#entryDialog').close();
    showToast(editing ? 'Entry updated' : 'Entry added to your hub');
  } catch (error) {
    $('#entryError').textContent = error.message;
  } finally {
    saveButton.disabled = false;
    saveButton.innerHTML = 'Save entry <span>→</span>';
  }
});

$('#confirmDeleteButton').addEventListener('click', async () => {
  if (!pendingDelete) return;
  const button = $('#confirmDeleteButton');
  const { kind, id } = pendingDelete;
  const list = kind === 'contribution' ? 'contributions' : 'hackathons';
  button.disabled = true;
  button.textContent = 'Deleting…';
  $('#confirmError').textContent = '';
  try {
    await requestJson(`/api/app/${list}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state[list] = state[list].filter(x => x.id !== id);
    render();
    $('#confirmDialog').close();
    if ($('#detailDialog').open) $('#detailDialog').close();
    pendingDelete = null;
    showToast('Entry deleted');
  } catch (error) {
    $('#confirmError').textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Delete entry';
  }
});

$('#detailEditButton').addEventListener('click', () => {
  if (!detailTarget) return;
  const { kind, id } = detailTarget;
  $('#detailDialog').close();
  openForm(kind, id);
});

$('#detailDeleteButton').addEventListener('click', () => {
  if (!detailTarget) return;
  openDeleteConfirm(detailTarget.kind, detailTarget.id);
});

$$('[data-close]').forEach(b => b.addEventListener('click', () => $(`#${b.dataset.close}`).close()));
$$('.nav-link').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
$$('[data-go]').forEach(b => b.addEventListener('click', () => showView(b.dataset.go)));
$('#brandLink').addEventListener('click', e => { e.preventDefault(); showView('overview'); });
$('#retryLoadButton').addEventListener('click', () => loadSharedData());

$('#quickAdd').addEventListener('click', () => openForm('contribution'));
$('#addFirstButton').addEventListener('click', () => openForm('contribution'));
$('#addContributionButton').addEventListener('click', () => openForm('contribution'));
$('#addHackathonButton').addEventListener('click', () => openForm('hackathon'));
$('#importCertificateButton').addEventListener('click', () => {
  $('#certificateFile').value = '';
  $('#certificateError').textContent = '';
  $('#certificateDialog').showModal();
});
$('#extractCertificateButton').addEventListener('click', async event => {
  const button = event.currentTarget;
  const file = $('#certificateFile').files[0];
  const error = $('#certificateError');
  error.textContent = '';
  if (!file) { error.textContent = 'Choose a certificate file first.'; return; }
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    error.textContent = 'Choose a PDF, JPG, PNG, or WEBP certificate.';
    return;
  }
  if (file.size > 2 * 1024 * 1024) { error.textContent = 'Choose a certificate that is 2 MB or smaller.'; return; }

  button.disabled = true;
  button.textContent = 'Reading certificate…';
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read this file.'));
      reader.readAsDataURL(file);
    });
    const result = await requestJson('/api/app/contributions/extract-certificate', {
      method: 'POST',
      body: JSON.stringify({ mimeType: file.type, dataBase64: String(dataUrl).split(',')[1] })
    });
    $('#certificateDialog').close();
    state.contributions.unshift(result.item);
    render();
    $('#certificateFile').value = '';
    showToast('Certificate details extracted and saved');
  } catch (caught) {
    error.textContent = caught.message;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Extract &amp; save <span>→</span>';
  }
});

$('#contributionSearch').addEventListener('input', render);
$('#contributionStatusFilter').addEventListener('change', render);
$('#contributionTypeFilter').addEventListener('change', render);
$('#clearContributionFilters').addEventListener('click', () => {
  $('#contributionSearch').value = '';
  $('#contributionStatusFilter').value = '';
  $('#contributionTypeFilter').value = '';
  render();
});

$('#hackathonSearch').addEventListener('input', render);
$('#hackathonStatusFilter').addEventListener('change', render);
$('#clearHackathonFilters').addEventListener('click', () => {
  $('#hackathonSearch').value = '';
  $('#hackathonStatusFilter').value = '';
  render();
});

document.addEventListener('click', e => {
  const viewBtn = e.target.closest('[data-view-record]');
  if (viewBtn) {
    const [kind, id] = viewBtn.dataset.viewRecord.split(':');
    openDetail(kind, id);
    return;
  }
  const del = e.target.closest('[data-delete]');
  if (del) {
    const [kind, id] = del.dataset.delete.split(':');
    openDeleteConfirm(kind, id);
    return;
  }
  const edit = e.target.closest('[data-edit]');
  if (edit) {
    const [kind, id] = edit.dataset.edit.split(':');
    openForm(kind, id);
  }
});

document.addEventListener('change', async e => {
  const sel = e.target.closest('[data-quick-status]');
  if (!sel) return;
  const [kind, id] = sel.dataset.quickStatus.split(':');
  const list = kind === 'contribution' ? 'contributions' : 'hackathons';
  const record = state[list].find(x => x.id === id);
  if (!record) return;
  const nextStatus = sel.value;
  sel.disabled = true;
  try {
    const payload = { ...record, status: nextStatus };
    const result = await requestJson(`/api/app/${list}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const idx = state[list].findIndex(x => x.id === id);
    if (idx >= 0) state[list][idx] = result.item;
    render();
    showToast(`Status updated to ${nextStatus}`);
  } catch (error) {
    sel.value = record.status;
    showToast(error.message);
  } finally {
    sel.disabled = false;
  }
});

function downloadCsv(filename, headers, rows) {
  const escapeCell = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escapeCell).join(','), ...rows.map(r => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

$('#exportContributionsBtn').addEventListener('click', () => {
  if (!state.contributions.length) return showToast('No contributions to export yet');
  downloadCsv(
    'contributor-hub-contributions.csv',
    ['Project', 'Title', 'Type', 'Status', 'Date', 'URL'],
    state.contributions.map(c => [c.project, c.title, c.type, c.status, c.date, c.url || ''])
  );
  showToast('Exported contributions CSV');
});

$('#exportHackathonsBtn').addEventListener('click', () => {
  if (!state.hackathons.length) return showToast('No hackathons to export yet');
  downloadCsv(
    'contributor-hub-hackathons.csv',
    ['Name', 'Date', 'Status', 'Idea', 'URL'],
    state.hackathons.map(h => [h.name, h.date, h.status, h.idea || '', h.url || ''])
  );
  showToast('Exported hackathons CSV');
});

// ── Floating Voice-Enabled Gemini Chatbot ───────────────────────────────────
let chatHistory = [];
let speechRecognition = null;
let isListening = false;

function toggleChatbot(open) {
  const panel = $('#chatbotPanel');
  const willOpen = typeof open === 'boolean' ? open : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !willOpen);
  if (willOpen) $('#chatInput').focus();
}

function appendChatBubble(role, text, model = '') {
  const box = $('#chatMessages');
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role}`;
  bubble.textContent = text;
  if (role === 'model') {
    const foot = document.createElement('div');
    foot.className = 'chat-bubble-foot';
    const meta = document.createElement('span');
    meta.textContent = model ? `Gemini (${model})` : 'Gemini Mentor';
    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'chat-speak-btn';
    speakBtn.textContent = '🔊 Read';
    speakBtn.addEventListener('click', () => {
      if (!('speechSynthesis' in window)) return showToast('Speech playback is not supported in this browser');
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(utter);
    });
    foot.append(meta, speakBtn);
    bubble.appendChild(foot);
  }
  box.appendChild(bubble);
  box.scrollTop = box.scrollHeight;
  return bubble;
}

async function sendChatMessage(rawPrompt) {
  const prompt = rawPrompt.trim();
  if (prompt.length < 8) {
    showToast('Please enter or speak at least 8 characters');
    return;
  }
  const welcome = $('#chatMessages .chat-welcome');
  if (welcome) welcome.classList.add('hidden');
  appendChatBubble('user', prompt);
  $('#chatInput').value = '';
  const thinkingBubble = appendChatBubble('model', 'Thinking…');
  $('#chatSendButton').disabled = true;

  const context = {
    contributions: state.contributions.slice(0, 8).map(({ project, title, type, status, date }) => ({ project, title, type, status, date })),
    hackathons: state.hackathons.slice(0, 5).map(({ name, date, status, idea }) => ({ name, date, status, idea }))
  };
  try {
    const body = await requestJson('/api/assistant', {
      method: 'POST',
      body: JSON.stringify({ prompt, context, history: chatHistory })
    });
    thinkingBubble.remove();
    appendChatBubble('model', body.suggestion, body.model || '');
    chatHistory.push({ role: 'user', text: prompt }, { role: 'model', text: body.suggestion });
    if (chatHistory.length > 10) chatHistory = chatHistory.slice(-10);
  } catch (error) {
    thinkingBubble.remove();
    appendChatBubble('model', `${error.message}\n\nVerify GEMINI_API_KEY in your server environment.`);
  } finally {
    $('#chatSendButton').disabled = false;
  }
}

$('#chatbotToggle').addEventListener('click', () => toggleChatbot());
$('#chatCloseButton').addEventListener('click', () => toggleChatbot(false));
$('#openAssistant').addEventListener('click', () => toggleChatbot(true));
$('#chatClearButton').addEventListener('click', () => {
  chatHistory = [];
  const box = $('#chatMessages');
  box.querySelectorAll('.chat-bubble').forEach(el => el.remove());
  const welcome = box.querySelector('.chat-welcome');
  if (welcome) welcome.classList.remove('hidden');
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
});

$$('.chat-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const prompt = chip.dataset.prompt || '';
    sendChatMessage(prompt);
  });
});

$('#chatForm').addEventListener('submit', e => {
  e.preventDefault();
  sendChatMessage($('#chatInput').value);
});

$('#chatInput').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChatMessage($('#chatInput').value);
  }
});

function stopVoiceInput() {
  if (speechRecognition && isListening) {
    try { speechRecognition.stop(); } catch { /* ignore */ }
  }
  isListening = false;
  $('#chatMicButton').classList.remove('listening');
  $('#chatVoiceStatus').classList.add('hidden');
}

$('#chatMicButton').addEventListener('click', () => {
  if (isListening) {
    stopVoiceInput();
    return;
  }
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    showToast('Voice input requires Chrome, Edge, or Safari');
    return;
  }
  speechRecognition = new SpeechRec();
  speechRecognition.lang = 'en-US';
  speechRecognition.interimResults = true;
  speechRecognition.continuous = false;

  isListening = true;
  $('#chatMicButton').classList.add('listening');
  $('#chatVoiceStatus').classList.remove('hidden');

  let finalTranscript = '';
  speechRecognition.onresult = event => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const t = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalTranscript += `${t} `;
      else interim += t;
    }
    $('#chatInput').value = (finalTranscript + interim).trim();
  };
  speechRecognition.onerror = () => {
    stopVoiceInput();
    showToast('Microphone could not capture speech');
  };
  speechRecognition.onend = () => {
    stopVoiceInput();
    if ($('#chatInput').value.trim().length >= 8) {
      $('#chatInput').focus();
    }
  };
  speechRecognition.start();
});

$('#chatStopMicButton').addEventListener('click', stopVoiceInput);

async function openNotificationsModal() {
  $('#webhookStatusMsg').textContent = '';
  $('#notificationsDialog').showModal();
  if (authenticated) {
    try {
      const data = await requestJson('/api/app/webhooks');
      state.webhooks = Array.isArray(data.events) ? data.events : [];
      renderWebhooksList();
    } catch (error) {
      $('#webhookStatusMsg').textContent = error.message;
    }
  }
}

$('#openNotifications').addEventListener('click', openNotificationsModal);
$('#openNotificationsFooter').addEventListener('click', openNotificationsModal);
$('#refreshWebhooksButton').addEventListener('click', async () => {
  $('#webhookStatusMsg').textContent = '';
  try {
    const data = await requestJson('/api/app/webhooks');
    state.webhooks = Array.isArray(data.events) ? data.events : [];
    renderWebhooksList();
    showToast('Webhook log refreshed');
  } catch (error) {
    $('#webhookStatusMsg').textContent = error.message;
  }
});

$('#testWebhookButton').addEventListener('click', async () => {
  const btn = $('#testWebhookButton');
  $('#webhookStatusMsg').textContent = '';
  btn.disabled = true;
  btn.textContent = 'Signing & sending…';
  try {
    const result = await requestJson('/api/app/webhooks/test', { method: 'POST', body: '{}' });
    if (result.event) {
      state.webhooks.unshift(result.event);
      renderWebhooksList();
    }
    showToast('Signed webhook verified and logged');
  } catch (error) {
    $('#webhookStatusMsg').textContent = error.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send signed test event';
  }
});

async function loadPersonalApiKeyMeta() {
  const metaEl = $('#personalApiKeyMeta');
  const revealEl = $('#personalApiKeyReveal');
  revealEl.classList.add('hidden');
  $('#personalApiKeyValue').textContent = '';
  try {
    const data = await requestJson('/api/app/apikey');
    metaEl.textContent = data.key?.prefix
      ? `Active key: ${data.key.prefix} (created ${fmtTimestamp(data.key.createdAt)})`
      : 'Generate a key to call /api/v1/* for your account.';
  } catch {
    metaEl.textContent = 'Generate a key to call /api/v1/* for your account.';
  }
}

$('#openWorkspaceMenu').addEventListener('click', async () => {
  await Promise.all([checkHealth(), authenticated ? loadPersonalApiKeyMeta() : Promise.resolve()]);
  $('#workspaceDialog').showModal();
});
$('#generateApiKeyButton').addEventListener('click', async () => {
  const btn = $('#generateApiKeyButton');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  try {
    const data = await requestJson('/api/app/apikey', { method: 'POST', body: '{}' });
    $('#personalApiKeyMeta').textContent = `Active key: ${data.key.prefix} — copy now, shown once.`;
    $('#personalApiKeyValue').textContent = data.apiKey;
    $('#personalApiKeyReveal').classList.remove('hidden');
    showToast('Personal API key generated');
  } catch (error) {
    showToast(error.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Rotate key';
  }
});
$('#copyApiKeyButton').addEventListener('click', async () => {
  const key = $('#personalApiKeyValue').textContent;
  if (!key) return;
  try {
    await navigator.clipboard.writeText(key);
    showToast('API key copied to clipboard');
  } catch {
    showToast('Select and copy the key shown above');
  }
});
$('#refreshHealthButton').addEventListener('click', async () => {
  await checkHealth();
  showToast('Health checks refreshed');
});
$('#workspaceDocsButton').addEventListener('click', () => {
  $('#workspaceDialog').close();
  $('#docsDialog').showModal();
});

$('#openApiDocs').addEventListener('click', () => $('#docsDialog').showModal());

let resetEmailAddress = '';

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';
  const isAuthTab = !isForgot && !isReset;

  $('#authTabs').classList.toggle('hidden', !isAuthTab);
  $('#loginForm').classList.toggle('hidden', !isAuthTab);
  $('#forgotForm').classList.toggle('hidden', !isForgot);
  $('#resetForm').classList.toggle('hidden', !isReset);

  $('#authTabLogin').classList.toggle('active', mode === 'login');
  $('#authTabLogin').setAttribute('aria-selected', String(mode === 'login'));
  $('#authTabRegister').classList.toggle('active', isRegister);
  $('#authTabRegister').setAttribute('aria-selected', String(isRegister));

  $('#signupNameWrap').classList.toggle('hidden', !isRegister);
  $('#signupConfirmWrap').classList.toggle('hidden', !isRegister);
  $('#openForgotPassword').classList.toggle('hidden', isRegister);
  $('#signupName').disabled = !isRegister;
  $('#signupName').required = isRegister;
  $('#signupConfirm').disabled = !isRegister;
  $('#signupConfirm').required = isRegister;

  if (isForgot) {
    $('#authKicker').textContent = 'ACCOUNT RECOVERY';
    $('#authHeading').textContent = 'Reset your password.';
    $('#authCopy').textContent = 'Enter your account email and we will send you a 6-digit verification code.';
    $('#forgotError').textContent = '';
  } else if (isReset) {
    $('#authKicker').textContent = 'EMAIL VERIFICATION';
    $('#authHeading').textContent = 'Enter your 6-digit code.';
    $('#authCopy').textContent = `We sent a 6-digit code to ${resetEmailAddress || 'your email'}. Enter it below with your new password.`;
    $('#resetError').textContent = '';
  } else {
    $('#authKicker').textContent = isRegister ? 'NEW CONTRIBUTOR ACCOUNT' : 'YOUR PRIVATE WORKSPACE';
    $('#authHeading').textContent = isRegister ? 'Create your space.' : 'Welcome back.';
    $('#authCopy').textContent = isRegister
      ? 'Sign up with your name, email, and a password to keep your own workspace.'
      : 'Sign in with your email and password to access your contributions and hackathons.';
  }
  $('#authPassword').setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
  $('#authSubmitButton').innerHTML = isRegister ? 'Create account <span>→</span>' : 'Sign in <span>→</span>';
  $('#loginError').textContent = '';
}

$('#authTabLogin').addEventListener('click', () => setAuthMode('login'));
$('#authTabRegister').addEventListener('click', () => setAuthMode('register'));
$('#openForgotPassword').addEventListener('click', () => {
  const typedEmail = $('#authEmail').value.trim();
  if (typedEmail) $('#forgotEmail').value = typedEmail;
  setAuthMode('forgot');
});
$('#backToSignIn1').addEventListener('click', () => setAuthMode('login'));
$('#backToSignIn2').addEventListener('click', () => setAuthMode('login'));
$('#closeLoginDialog').addEventListener('click', () => $('#loginDialog').close());

// Landing page → open login dialog
function openAuthDialog(mode) { setAuthMode(mode); $('#loginDialog').showModal(); }
$('#landingSignIn').addEventListener('click', () => openAuthDialog('login'));
$('#landingGetStarted').addEventListener('click', () => openAuthDialog('register'));
$('#landingSignIn2').addEventListener('click', () => openAuthDialog('login'));
$('#landingCreateAccount').addEventListener('click', () => openAuthDialog('register'));
$('#landingBottomCta').addEventListener('click', () => openAuthDialog('register'));

function setAuthUi(isAuthed, user = null) {
  authenticated = isAuthed;
  currentUser = isAuthed ? user : null;
  document.body.classList.toggle('is-locked', !isAuthed);
  $('#signOut').classList.toggle('hidden', !isAuthed);
  $('#chatbotWidget').classList.toggle('hidden', !isAuthed);
  if (!isAuthed) toggleChatbot(false);
  if (user) {
    $('#userDisplayName').textContent = user.name || 'Your workspace';
    $('#userAvatar').textContent = initials(user.name || user.email || 'Y');
    $('#workspaceAccountSummary').innerHTML = `<b>${escapeHtml(user.name || 'Contributor')}</b><span>${escapeHtml(user.email || '')}</span>`;
  } else {
    $('#userDisplayName').textContent = 'Your workspace';
    $('#userAvatar').textContent = 'Y';
    $('#workspaceAccountSummary').innerHTML = '';
  }
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const button = $('#authSubmitButton');
  const email = $('#authEmail').value.trim();
  const password = $('#authPassword').value;
  $('#loginError').textContent = '';

  if (authMode === 'register') {
    const name = $('#signupName').value.trim();
    const confirm = $('#signupConfirm').value;
    if (name.length < 2) {
      $('#loginError').textContent = 'Please enter your name (at least 2 characters).';
      return;
    }
    if (password !== confirm) {
      $('#loginError').textContent = 'Passwords do not match.';
      return;
    }
  }

  button.disabled = true;
  try {
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const payload = authMode === 'register'
      ? { name: $('#signupName').value.trim(), email, password }
      : { email, password };
    const result = await requestJson(endpoint, { method: 'POST', body: JSON.stringify(payload) });
    $('#loginForm').reset();
    setAuthMode('login');
    setAuthUi(true, result.user);
    $('#loginDialog').close();
    await Promise.all([loadSharedData(), checkHealth()]);
    showToast(endpoint.endsWith('register') ? 'Account created and signed in' : 'Signed in to your workspace');
  } catch (error) {
    $('#loginError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function sendPasswordResetCode(email) {
  const result = await requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
  resetEmailAddress = email;
  setAuthMode('reset');
  showToast(result.message || 'Verification code sent');
}

$('#forgotForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#forgotSubmitButton');
  const email = $('#forgotEmail').value.trim();
  $('#forgotError').textContent = '';
  btn.disabled = true;
  btn.textContent = 'Sending code…';
  try {
    await sendPasswordResetCode(email);
  } catch (error) {
    $('#forgotError').textContent = error.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Send 6-digit code <span>→</span>';
  }
});

$('#resendCodeButton').addEventListener('click', async () => {
  if (!resetEmailAddress) return setAuthMode('forgot');
  $('#resetError').textContent = '';
  try {
    await sendPasswordResetCode(resetEmailAddress);
  } catch (error) {
    $('#resetError').textContent = error.message;
  }
});

$('#resetForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#resetSubmitButton');
  const code = $('#resetCode').value.trim();
  const newPassword = $('#resetNewPassword').value;
  const confirm = $('#resetConfirmPassword').value;
  $('#resetError').textContent = '';
  if (newPassword !== confirm) {
    $('#resetError').textContent = 'Passwords do not match.';
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Resetting…';
  try {
    const result = await requestJson('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email: resetEmailAddress, code, newPassword })
    });
    $('#resetForm').reset();
    setAuthMode('login');
    setAuthUi(true, result.user);
    $('#loginDialog').close();
    await Promise.all([loadSharedData(), checkHealth()]);
    showToast('Password updated and signed in');
  } catch (error) {
    $('#resetError').textContent = error.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Reset password &amp; sign in <span>→</span>';
  }
});

$('#signOut').addEventListener('click', async () => {
  try {
    await requestJson('/api/auth/logout', { method: 'POST' });
  } catch {
    // Clear local state regardless
  }
  setAuthUi(false, null);
  state = { contributions: [], hackathons: [], webhooks: [] };
  loadError = '';
  updateBanner();
  render();
  setAuthMode('login');
  // Landing page shows automatically (body.is-locked)
});

async function boot() {
  setAuthUi(false, null);
  setAuthMode('login');
  render();
  checkHealth();
  try {
    const response = await fetch('/api/auth/me');
    const session = await response.json();
    if (session.authenticated && session.user) {
      setAuthUi(true, session.user);
      await loadSharedData();
      return;
    }
  } catch {
    // Fall through — landing page already visible
  }
  // Don't auto-open login dialog; landing page is shown instead
}

boot();
