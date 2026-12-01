// Universal Deadline Agent Web Dashboard Application

let currentUser = null;
let authMode = 'login';

// Automatically attach Bearer token & cookies on all /v1/ API calls
const _origFetch = window.fetch.bind(window);
window.fetch = (url, opts = {}) => {
  const options = { credentials: 'same-origin', ...opts };
  const token = localStorage.getItem('uda_token');
  if (token && typeof url === 'string' && url.startsWith('/v1/')) {
    options.headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
  }
  return _origFetch(url, options);
};

document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
  initAuthGate();
  initTabs();
  initGlobalSearch();
  initSimulator();
  initModal();
  initConnectorModal();
  initGCalModal();
  initFacultyPortal();
  initSettings();

  handleOAuthRedirectNotice();
  const authed = await checkAuthSession();
  if (authed) {
    await loadAllData();
  }
});

// ----------------- Tab Navigation -----------------

function switchTab(target) {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(t => {
    if (t.dataset.tab === target) {
      t.classList.add('active', 'text-white');
      t.classList.remove('text-zinc-400');
    } else {
      t.classList.remove('active', 'text-white');
      t.classList.add('text-zinc-400');
    }
  });

  document.querySelectorAll('.tab-view').forEach(view => {
    view.classList.add('hidden');
  });
  const activeView = document.getElementById(`view-${target}`);
  if (activeView) activeView.classList.remove('hidden');

  if (target === 'home') { loadTasks(); loadAnnouncements(); }
  if (target === 'inbox') loadInbox();
  if (target === 'tasks') loadTasks();
  if (target === 'faculty') loadAnnouncements();
  if (target === 'connectors') loadConnectors();
  if (target === 'audit') loadAuditLogs();
  if (target === 'settings') loadSettings();
}

function initTabs() {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
}

function initGlobalSearch() {
  const input = document.getElementById('global-search');
  if (!input) return;

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
    }
  });

  input.addEventListener('input', () => {
    loadTasks(input.value.trim().toLowerCase());
  });
}

// ----------------- Data Loading -----------------

async function loadAllData() {
  await Promise.all([loadStats(), loadInbox(), loadTasks(), loadConnectors(), loadAnnouncements()]);
}

async function loadStats() {
  try {
    const res = await fetch('/v1/stats');
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById('stat-pending').innerText = data.pending_confirmations;
    document.getElementById('stat-open').innerText = data.open_tasks;
    document.getElementById('stat-done').innerText = data.done_tasks;
    document.getElementById('nav-mode-badge').innerText = data.user_mode.replace('_', ' ');

    const inboxBadge = document.getElementById('tab-inbox-badge');
    if (data.pending_confirmations > 0) {
      inboxBadge.innerText = data.pending_confirmations;
      inboxBadge.classList.remove('hidden');
    } else {
      inboxBadge.classList.add('hidden');
    }

    const facBadge = document.getElementById('tab-faculty-badge');
    if (facBadge && data.announcements_count > 0) {
      facBadge.innerText = data.announcements_count;
      facBadge.classList.remove('hidden');
    }

    document.getElementById('tab-tasks-badge').innerText = data.open_tasks;
  } catch (err) {
    console.error('Failed to load stats:', err);
  }
}

// ----------------- Tab 1: Review Inbox -----------------

async function loadInbox() {
  const container = document.getElementById('inbox-cards-list');
  try {
    const res = await fetch('/v1/confirmations');
    const cards = await res.json();

    if (!cards || cards.length === 0) {
      container.innerHTML = `
        <div class="obsidian-card text-center py-14 rounded-2xl">
          <i data-lucide="inbox" class="w-10 h-10 mx-auto text-zinc-400 mb-3"></i>
          <p class="text-base text-white font-semibold">All caught up!</p>
          <p class="text-xs text-zinc-500 mt-1">No pending confirmation cards awaiting review.</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    container.innerHTML = cards.map(c => {
      const draft = c.draft || {};
      const confScore = Math.round((draft.confidence || 0.8) * 100);
      const confBadgeClass = confScore >= 85 ? 'badge-conf-high' : (confScore >= 50 ? 'badge-conf-mid' : 'badge-conf-low');
      const dueStr = draft.due_datetime ? new Date(draft.due_datetime).toLocaleString() : 'Date/time not specified';
      const ambiguitiesHtml = (draft.ambiguities && draft.ambiguities.length > 0)
        ? `<div class="mt-2 text-xs text-amber-300/80 bg-amber-500/10 p-2 rounded border border-amber-500/20">
             ⚠️ Ambiguity: ${draft.ambiguities.join(', ')}
           </div>`
        : '';

      return `
        <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-5 hover:border-indigo-500/40 transition">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div class="flex items-center space-x-2">
                <span class="text-xs uppercase px-2 py-0.5 rounded font-semibold bg-indigo-500/20 text-indigo-300">${draft.type || 'deadline'}</span>
                <span class="text-xs px-2 py-0.5 rounded font-mono font-semibold ${confBadgeClass}">${confScore}% Confidence</span>
                <span class="text-xs text-slate-400">Action: <span class="text-slate-200 uppercase font-mono">${draft.action || 'create'}</span></span>
              </div>
              <h3 class="text-base font-bold text-white mt-2">${draft.title || 'Untitled Task'}</h3>
            </div>
            <div class="flex items-center space-x-2">
              <button onclick="acceptConfirmation('${c.id}')" class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 transition shadow-sm shadow-emerald-600/30">
                <i data-lucide="check" class="w-3.5 h-3.5"></i>
                <span>Add to Calendar</span>
              </button>
              <button onclick="rejectConfirmation('${c.id}')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium border border-slate-700 transition">
                Ignore
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 text-xs text-slate-300 bg-slate-900/60 p-3 rounded-lg border border-slate-800/80">
            <div>
              <span class="text-slate-500 font-medium">Proposed Due Date:</span>
              <p class="font-semibold text-slate-200 mt-0.5">${dueStr}</p>
            </div>
            <div>
              <span class="text-slate-500 font-medium">Original Quote:</span>
              <p class="italic text-slate-300 mt-0.5">"${draft.source_quote || draft.description || 'N/A'}"</p>
            </div>
          </div>

          ${ambiguitiesHtml}
        </div>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<p class="text-xs text-rose-400">Error loading review inbox.</p>`;
  }
}

async function acceptConfirmation(id) {
  try {
    const res = await fetch(`/v1/confirmations/${id}/accept`, { method: 'POST' });
    if (res.ok) {
      await loadAllData();
    }
  } catch (err) {
    alert('Failed to accept item');
  }
}

async function rejectConfirmation(id) {
  try {
    const res = await fetch(`/v1/confirmations/${id}/reject`, { method: 'POST' });
    if (res.ok) {
      await loadAllData();
    }
  } catch (err) {
    alert('Failed to reject item');
  }
}

// ----------------- Tab 2: Tasks Table -----------------

async function loadTasks(searchQuery = '') {
  const statusFilter = document.getElementById('filter-task-status').value;
  const tbody = document.getElementById('tasks-table-body');
  const homePreview = document.getElementById('home-tasks-preview');
  try {
    const url = statusFilter ? `/v1/tasks?status=${statusFilter}` : '/v1/tasks';
    const res = await fetch(url);
    let tasks = await res.json();

    if (searchQuery) {
      tasks = tasks.filter(t =>
        (t.title || '').toLowerCase().includes(searchQuery) ||
        (t.source_quote || '').toLowerCase().includes(searchQuery) ||
        (t.source_channel || '').toLowerCase().includes(searchQuery)
      );
    }

    if (homePreview) {
      if (!tasks || tasks.length === 0) {
        homePreview.innerHTML = `<p class="text-zinc-500 py-3">No upcoming deadlines yet. Forward a message to your Telegram bot or add one above.</p>`;
      } else {
        homePreview.innerHTML = tasks.slice(0, 4).map(t => {
          const dueStr = t.due_at ? new Date(t.due_at).toLocaleString() : 'TBD';
          return `
            <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
              <div class="min-w-0 pr-3">
                <p class="text-xs font-semibold text-white truncate">${t.title}</p>
                <p class="text-[11px] text-zinc-500 truncate">${t.source_channel || 'Direct'}</p>
              </div>
              <span class="text-[11px] font-mono text-zinc-300 shrink-0">${dueStr}</span>
            </div>
          `;
        }).join('');
      }
    }

    if (!tasks || tasks.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-10 text-xs text-zinc-500">
            No deadlines found matching filter.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = tasks.map(t => {
      const isDone = t.status === 'done';
      const dueStr = t.due_at ? new Date(t.due_at).toLocaleString() : 'All-day / Unspecified';
      const typeBadge = 'bg-white/[0.06] text-zinc-200 border-white/15';

      return `
        <tr class="hover:bg-white/[0.03] transition">
          <td class="px-5 py-3.5">
            <div class="font-semibold ${isDone ? 'line-through text-zinc-500' : 'text-white'}">${t.title}</div>
            <div class="text-[11px] text-zinc-500 truncate max-w-xs italic">"${t.source_quote || ''}"</div>
          </td>
          <td class="px-4 py-3.5">
            <span class="text-[10px] uppercase font-semibold px-2.5 py-0.5 rounded-full border ${typeBadge}">${t.type}</span>
          </td>
          <td class="px-4 py-3.5 text-xs text-zinc-300 font-mono">
            ${dueStr}
          </td>
          <td class="px-4 py-3.5 text-xs text-zinc-400">
            ${t.source_channel || 'Direct'}
          </td>
          <td class="px-4 py-3.5 text-xs">
            <span class="inline-flex items-center space-x-1 text-emerald-400">
              <i data-lucide="calendar" class="w-3.5 h-3.5"></i>
              <span>${t.calendar_provider || 'local_ics'}</span>
            </span>
          </td>
          <td class="px-5 py-3.5 text-right space-x-1">
            ${!isDone ? `
              <button onclick="markTaskDone('${t.id}')" title="Mark Done" class="p-1.5 text-zinc-400 hover:text-emerald-400 rounded-lg hover:bg-white/[0.06]">
                <i data-lucide="check" class="w-4 h-4"></i>
              </button>
              <button onclick="snoozeTask('${t.id}', 24)" title="Snooze 24h" class="p-1.5 text-zinc-400 hover:text-amber-300 rounded-lg hover:bg-white/[0.06]">
                <i data-lucide="clock-4" class="w-4 h-4"></i>
              </button>
            ` : `
              <span class="text-xs text-emerald-400 font-semibold mr-2">Done</span>
            `}
            <button onclick="deleteTask('${t.id}')" title="Delete" class="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-white/[0.06]">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    console.error('Failed to load tasks:', err);
  }
}

async function markTaskDone(id) {
  await fetch(`/v1/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'done' })
  });
  await loadAllData();
}

async function snoozeTask(id, hours) {
  await fetch(`/v1/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snooze_hours: hours })
  });
  await loadAllData();
}

async function deleteTask(id) {
  if (confirm('Delete this deadline?')) {
    await fetch(`/v1/tasks/${id}`, { method: 'DELETE' });
    await loadAllData();
  }
}

// ----------------- Tab 3: Pipeline Simulator -----------------

let autoStreamInterval = null;

function initSimulator() {
  const btnRun = document.getElementById('btn-run-sim');
  const btnSample = document.getElementById('btn-quick-sample');
  const btnAutoStream = document.getElementById('btn-toggle-auto-stream');
  const autoStreamLabel = document.getElementById('auto-stream-label');

  const samples = [
    {
      source: 'telegram',
      sender: 'Prof. Rao',
      channel: 'CS-Final-Project',
      text: 'Final report and code repository submission deadline is next Friday 5pm.'
    },
    {
      source: 'telegram',
      sender: 'Class Rep',
      channel: 'BTech CSE Group',
      text: 'Kal shaam 5 baje tak physics lab manual jama karo sabhi students.'
    },
    {
      source: 'telegram',
      sender: 'Project Lead',
      channel: 'Capstone Team',
      text: 'Standup moved to 10:30 tomorrow instead of 9am.'
    },
    {
      source: 'telegram',
      sender: 'Academics',
      channel: 'Exam Cell',
      text: 'Semester End Examination will commence on 15 Dec 2026 at 9:30 AM.'
    },
    {
      source: 'telegram',
      sender: 'Friend',
      channel: 'Memes Chat',
      text: 'Haha yeah totally, maybe in another life I will finish by never lol'
    }
  ];
  let sampleIndex = 0;

  if (btnAutoStream) {
    btnAutoStream.addEventListener('click', () => {
      if (autoStreamInterval) {
        clearInterval(autoStreamInterval);
        autoStreamInterval = null;
        btnAutoStream.classList.remove('bg-rose-600', 'hover:bg-rose-500');
        btnAutoStream.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
        autoStreamLabel.innerText = 'Start Autonomous Stream';
      } else {
        btnAutoStream.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
        btnAutoStream.classList.add('bg-rose-600', 'hover:bg-rose-500');
        autoStreamLabel.innerText = 'Pause Autonomous Stream';

        const runNextMessage = async () => {
          const s = samples[sampleIndex % samples.length];
          sampleIndex++;
          document.getElementById('sim-source').value = s.source;
          document.getElementById('sim-sender').value = s.sender;
          document.getElementById('sim-channel').value = s.channel;
          document.getElementById('sim-text').value = s.text;

          try {
            // Send directly to universal ingest so it auto-adds to calendar and triggers pipeline
            const res = await fetch('/v1/ingest', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                source: s.source,
                sender: s.sender,
                channel_name: s.channel,
                text: s.text
              })
            });
            const data = await res.json();
            
            // Also update simulator visual inspector
            const simRes = await fetch('/v1/pipeline/simulate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(s)
            });
            const simData = await simRes.json();
            renderSimulatorOutput(simData);

            await loadAllData();
          } catch (e) {
            console.error('Auto-stream error:', e);
          }
        };

        runNextMessage();
        autoStreamInterval = setInterval(runNextMessage, 6000);
      }
    });
  }

  btnSample.addEventListener('click', () => {
    const s = samples[sampleIndex % samples.length];
    sampleIndex++;
    document.getElementById('sim-source').value = s.source;
    document.getElementById('sim-sender').value = s.sender;
    document.getElementById('sim-channel').value = s.channel;
    document.getElementById('sim-text').value = s.text;
  });

  btnRun.addEventListener('click', async () => {
    const payload = {
      source: document.getElementById('sim-source').value,
      sender: document.getElementById('sim-sender').value,
      channel: document.getElementById('sim-channel').value,
      text: document.getElementById('sim-text').value
    };

    if (!payload.text.trim()) {
      alert('Please enter a message text');
      return;
    }

    btnRun.disabled = true;
    btnRun.innerHTML = '<span>Processing...</span>';

    try {
      const res = await fetch('/v1/pipeline/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      renderSimulatorOutput(data);
    } catch (err) {
      alert('Error running simulation: ' + err.message);
    } finally {
      btnRun.disabled = false;
      btnRun.innerHTML = '<i data-lucide="play" class="w-4 h-4"></i><span>Process Through Pipeline</span>';
      if (window.lucide) window.lucide.createIcons();
    }
  });
}

function renderSimulatorOutput(data) {
  document.getElementById('sim-output-empty').classList.add('hidden');
  const stages = document.getElementById('sim-output-stages');
  stages.classList.remove('hidden');

  // Stage 1: Normalized
  document.getElementById('sim-stage1-content').innerText = 
    `Source: ${data.unified_message.source} | Channel: ${data.unified_message.channel.name} | Sender: ${data.unified_message.sender.name}\nHash: ${data.unified_message.raw_hash}`;

  // Stage 2: Filter
  const s2Badge = document.getElementById('sim-stage2-badge');
  if (data.filter.passed) {
    s2Badge.className = 'text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300';
    s2Badge.innerText = 'PASSED (LLM INVOKED)';
  } else {
    s2Badge.className = 'text-[10px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300';
    s2Badge.innerText = 'FILTERED OUT (TOKEN SAVED)';
  }
  document.getElementById('sim-stage2-content').innerText = data.filter.reason;

  // Stage 3: Context
  document.getElementById('sim-stage3-content').innerText = 
    `Reference Timestamp: ${data.context_summary.now} (${data.context_summary.weekday})\nOpen Tasks In Context: ${data.context_summary.open_tasks_count}`;

  // Stage 4: AI Extraction
  const s4Content = document.getElementById('sim-stage4-content');
  if (data.extracted_items && data.extracted_items.length > 0) {
    s4Content.innerText = JSON.stringify(data.extracted_items, null, 2);
  } else {
    s4Content.innerText = '{"items": []} (No actionable deadline found)';
  }

  // Stage 5: Decision Engine
  const s5Badge = document.getElementById('sim-stage5-badge');
  const s5Content = document.getElementById('sim-stage5-content');
  if (data.decisions && data.decisions.length > 0) {
    const d = data.decisions[0];
    s5Badge.className = d.action === 'auto_add' ? 'text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300' : 'text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300';
    s5Badge.innerText = d.action.toUpperCase();
    s5Content.innerText = `Decision: ${d.action}\nReason: ${d.reason}\nConflict Detected: ${d.conflict ? 'YES (' + d.conflict_details + ')' : 'None'}`;
  } else {
    s5Badge.className = 'text-[10px] px-2 py-0.5 rounded bg-slate-700 text-slate-300';
    s5Badge.innerText = 'NONE';
    s5Content.innerText = 'No decision required (non-actionable message)';
  }
}

// ----------------- Tab 4: Connectors (Telegram-Only) -----------------

async function loadConnectors() {
  const grid = document.getElementById('connectors-grid');
  try {
    const res = await fetch('/v1/connectors');
    const connectors = await res.json();
    const c = connectors[0];
    if (!c) return;

    const isConfigured = c.is_configured;
    const statusBadge = isConfigured
      ? `<span class="text-xs uppercase font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span><span>Connected ${c.bot_username ? '(@' + c.bot_username + ')' : ''}</span></span>`
      : '<span class="text-xs uppercase font-semibold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">Needs Bot Token</span>';

    const chatStatus = c.chat_linked
      ? '<span class="text-emerald-400 font-semibold">✅ Direct Chat Linked to your account (Ready for personal reminders & replies)</span>'
      : `<span class="text-amber-300">⚠️ Not linked to your account yet. Click <b>Link My Telegram</b> below or send <code>${c.telegram_login_cmd || '/login email password'}</code> to the bot.</span>`;

    const groupStatus = isConfigured
      ? (c.can_read_all_group_messages
          ? '<span class="text-emerald-400 font-semibold">✅ Group Privacy Mode Disabled (Reads all group messages)</span>'
          : '<span class="text-amber-300">ℹ️ Group Privacy Mode is ON — to read group chats, send <code>/setprivacy</code> → Disable in <b>@BotFather</b> (or make the bot a Group Admin).</span>')
      : '';

    const linkUrl = c.telegram_link_url || '/go/telegram';
    const heroTg = document.getElementById('btn-hero-telegram');
    const hdrTg = document.getElementById('btn-header-telegram');
    if (heroTg && c.telegram_link_url) heroTg.href = c.telegram_link_url;
    if (hdrTg && c.telegram_link_url) hdrTg.href = c.telegram_link_url;

    const redirectFull = `${window.location.origin}/go/telegram`;

    grid.innerHTML = `
      <div class="obsidian-card rounded-2xl p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center space-x-3.5">
            <div class="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-white">
              <i data-lucide="send" class="w-6 h-6"></i>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">${c.name}</h3>
              <p class="text-xs text-zinc-400">${c.desc}</p>
            </div>
          </div>
          ${statusBadge}
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-black/50 p-4 rounded-xl border border-white/[0.07]">
          <div>
            <p class="text-zinc-500 uppercase text-[10px] font-semibold mb-1">1. Personal Account & Reminder Link</p>
            <p>${isConfigured ? chatStatus : 'Connect your Bot Token first.'}</p>
          </div>
          <div>
            <p class="text-zinc-500 uppercase text-[10px] font-semibold mb-1">2. Direct Telegram Redirect Link</p>
            <p class="text-zinc-300 break-all">${isConfigured && c.telegram_link_url ? `<a href="${c.telegram_link_url}" target="_blank" class="text-emerald-400 underline">${c.telegram_link_url}</a>` : `<a href="${redirectFull}" target="_blank" class="text-emerald-400 underline">${redirectFull}</a>`}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
          <span class="text-xs font-mono text-zinc-500">Live Polling: Every 4s • Multi-User Routing: <span class="text-emerald-400">Active</span></span>
          <div class="flex flex-wrap items-center gap-2">
            ${isConfigured && c.telegram_link_url ? `
              <a href="${linkUrl}" target="_blank" class="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-full text-xs font-semibold transition">
                ${c.chat_linked ? 'Open / Re-link Telegram ↗' : 'Link My Telegram Account ↗'}
              </a>
            ` : ''}
            ${isConfigured ? `
              <button onclick="sendTelegramTestPing()" class="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/15 rounded-full text-xs font-semibold transition">
                Send Test Ping
              </button>
            ` : ''}
            <button onclick="openConfigureModal('telegram', 'Telegram Bot API')" class="px-5 py-2 bg-white hover:bg-zinc-200 text-black rounded-full text-xs font-semibold shadow-sm transition">
              ${isConfigured ? 'Update Bot Token →' : 'Connect Telegram Bot →'}
            </button>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    grid.innerHTML = `<p class="text-xs text-rose-400">Error loading Telegram connector status.</p>`;
  }

  await loadGoogleCalendarCard();
}

async function loadGoogleCalendarCard() {
  const gcalGrid = document.getElementById('google-calendar-card');
  if (!gcalGrid) return;
  try {
    const res = await fetch('/v1/calendar/status');
    const st = await res.json();
    const isConnected = !!st.google_connected;
    const badge = isConnected
      ? `<span class="text-xs uppercase font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span><span>Connected (${st.calendar_summary || 'Primary'})</span></span>`
      : `<span class="text-xs uppercase font-semibold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">Local .ics Fallback</span>`;

    gcalGrid.innerHTML = `
      <div class="obsidian-card rounded-2xl p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center space-x-3.5">
            <div class="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-white">
              <i data-lucide="calendar" class="w-6 h-6"></i>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">Google Calendar & Native Notifications</h3>
              <p class="text-xs text-zinc-400">Syncs every deadline to Google Calendar with Email (1d before) & Push/Popup (3h, 30m, 10m before) alerts.</p>
            </div>
          </div>
          ${badge}
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-black/50 p-4 rounded-xl border border-white/[0.07]">
          <div>
            <p class="text-zinc-500 uppercase text-[10px] font-semibold mb-1">1. Google Calendar Notifications</p>
            <p class="${isConnected ? 'text-emerald-400 font-semibold' : 'text-zinc-300'}">${isConnected ? '✅ Email (1d) + Popup (3h, 30m, 10m) + Live Telegram Calendar Alerts Active' : 'Connect Google OAuth2 to enable native Google Calendar email & push alerts.'}</p>
          </div>
          <div>
            <p class="text-zinc-500 uppercase text-[10px] font-semibold mb-1">2. Upcoming Event Sync</p>
            <p class="text-zinc-300">${isConnected ? 'Polls Google Calendar every 60s and notifies you on Telegram 30m before events.' : 'Currently exporting via local RFC-5545 Webcal/ICS feed.'}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
          <span class="text-xs font-mono text-zinc-500">Provider: <span class="text-zinc-300">${st.provider}</span></span>
          <div class="flex flex-wrap items-center gap-2">
            ${isConnected ? `
              <button onclick="syncAllToGoogleCalendar()" class="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/15 rounded-full text-xs font-semibold transition">
                Sync Open Tasks Now
              </button>
              <button onclick="viewGoogleCalendarEvents()" class="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/15 rounded-full text-xs font-semibold transition">
                Live Events
              </button>
              <button onclick="disconnectGoogleCalendar()" class="px-4 py-2 bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-full text-xs font-semibold transition">
                Disconnect
              </button>
            ` : ''}
            <button onclick="openGCalModal()" class="px-5 py-2 bg-white hover:bg-zinc-200 text-black rounded-full text-xs font-semibold shadow-sm transition">
              ${isConnected ? 'Update Google OAuth →' : 'Connect Google Calendar →'}
            </button>
          </div>
        </div>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
  } catch (e) {
    console.error('Error loading Google Calendar card:', e);
  }
}

async function sendTelegramTestPing() {
  try {
    const res = await fetch('/v1/connectors/telegram/test-message', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      alert(data.detail || 'Could not send test message.');
    } else {
      alert('✅ Test message sent to your Telegram! Check your Telegram app.');
    }
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

function openConfigureModal(type, name) {
  const modal = document.getElementById('modal-configure-connector');
  const title = document.getElementById('conn-modal-title');
  const guide = document.getElementById('conn-modal-guide');
  const tokenLabel = document.getElementById('conn-modal-token-label');
  const tokenInput = document.getElementById('conn-modal-token');
  const typeInput = document.getElementById('conn-modal-type');
  const statusMsg = document.getElementById('conn-modal-status-msg');

  typeInput.value = type;
  title.innerText = `Connect ${name}`;
  tokenInput.value = '';
  statusMsg.classList.add('hidden');

  if (type === 'telegram') {
    tokenLabel.innerText = 'Telegram Bot Token';
    tokenInput.placeholder = 'e.g. 7123456789:AAHxyz...';
    guide.innerHTML = `
      <p class="font-semibold text-white mb-1">How to connect real Telegram in 30 seconds:</p>
      <ol class="list-decimal list-inside space-y-1 text-slate-300">
        <li>Open Telegram and search for <b>@BotFather</b></li>
        <li>Send <code class="text-indigo-300">/newbot</code> and choose a name & username for your bot</li>
        <li>Copy the API Bot Token and paste it below</li>
      </ol>
      <p class="mt-2 text-indigo-300 text-[11px]">The agent will immediately start listening to groups or direct chats where you add your bot!</p>
    `;
  } else if (type === 'slack') {
    tokenLabel.innerText = 'Slack Bot User OAuth Token';
    tokenInput.placeholder = 'xoxb-...';
    guide.innerHTML = `
      <p class="font-semibold text-white mb-1">Slack Workspace Integration:</p>
      <p>Create a Slack App at <code class="text-indigo-300">api.slack.com/apps</code>, add bot permissions for <code class="text-indigo-300">channels:history</code>, and paste your Bot Token here.</p>
    `;
  } else if (type === 'gmail') {
    tokenLabel.innerText = 'Google OAuth Client ID / Key';
    tokenInput.placeholder = 'Enter Google Cloud Client ID or Service Account...';
    guide.innerHTML = `
      <p class="font-semibold text-white mb-1">Gmail API Integration:</p>
      <p>Configure Google Cloud OAuth credentials to allow read-only deadline extraction and push notifications from your inbox.</p>
    `;
  } else if (type === 'whatsapp') {
    tokenLabel.innerText = 'Meta WhatsApp Cloud API Token / Secret';
    tokenInput.placeholder = 'Meta token or bridge secret...';
    guide.innerHTML = `
      <p class="font-semibold text-white mb-1">WhatsApp Integration:</p>
      <p>Configure Meta Cloud API credentials or use forwarded messages to your private ingest endpoint.</p>
    `;
  }

  modal.classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

function initConnectorModal() {
  const modal = document.getElementById('modal-configure-connector');
  const closes = document.querySelectorAll('.conn-modal-close');
  const btnSave = document.getElementById('conn-modal-btn-save');

  closes.forEach(c => c.addEventListener('click', () => modal.classList.add('hidden')));

  btnSave.addEventListener('click', async () => {
    const type = document.getElementById('conn-modal-type').value;
    const token = document.getElementById('conn-modal-token').value.trim();
    const statusMsg = document.getElementById('conn-modal-status-msg');

    if (!token) {
      alert('Please enter a valid credential or token');
      return;
    }

    btnSave.disabled = true;
    btnSave.innerText = 'Verifying with Provider...';

    try {
      const res = await fetch(`/v1/connectors/${type}/configure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token })
      });
      const data = await res.json();

      if (!res.ok) {
        statusMsg.className = 'text-xs p-2.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30';
        statusMsg.innerText = data.detail || 'Failed to authenticate credential with provider.';
        statusMsg.classList.remove('hidden');
      } else {
        statusMsg.className = 'text-xs p-2.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
        const botName = data.bot_username ? ` (Connected to @${data.bot_username})` : '';
        statusMsg.innerText = `Connected successfully!${botName} Real-time listening is now active.`;
        statusMsg.classList.remove('hidden');

        setTimeout(() => {
          modal.classList.add('hidden');
          loadConnectors();
        }, 1200);
      }
    } catch (e) {
      alert('Error saving connector: ' + e.message);
    } finally {
      btnSave.disabled = false;
      btnSave.innerText = 'Test & Connect';
    }
  });

  const btnAddNew = document.getElementById('btn-add-connector');
  if (btnAddNew) {
    btnAddNew.addEventListener('click', () => openConfigureModal('telegram', 'Telegram Bot'));
  }
}

// ----------------- Tab 5: Audit Log -----------------

async function loadAuditLogs() {
  const container = document.getElementById('audit-list');
  try {
    const res = await fetch('/v1/audit-logs?limit=30');
    const logs = await res.json();

    if (!logs || logs.length === 0) {
      container.innerHTML = `<div class="text-slate-500 text-center py-6">No audit records yet.</div>`;
      return;
    }

    container.innerHTML = logs.map(l => {
      const timeStr = l.timestamp ? new Date(l.timestamp).toLocaleTimeString() : '';
      return `
        <div class="flex items-start space-x-3 p-2 rounded hover:bg-slate-800/50">
          <span class="text-slate-500 text-[11px] shrink-0 font-mono">${timeStr}</span>
          <span class="text-indigo-400 font-semibold shrink-0 uppercase text-[11px]">${l.event}</span>
          <span class="text-slate-300 text-[11px] truncate">${JSON.stringify(l.details)}</span>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-rose-400">Error loading audit logs.</p>`;
  }
}

// ----------------- Tab 6: Settings -----------------

async function loadSettings() {
  try {
    const res = await fetch('/v1/settings');
    const data = await res.json();
    document.getElementById('setting-mode').value = data.mode || 'ask_first';
    document.getElementById('setting-timezone').value = data.timezone || 'Asia/Kolkata';
    document.getElementById('setting-locale').value = data.locale || 'en_IN';
    document.getElementById('setting-quiet-start').value = data.quiet_hours_start || '22:00';
    document.getElementById('setting-quiet-end').value = data.quiet_hours_end || '08:00';
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

function initSettings() {
  document.getElementById('btn-save-settings').addEventListener('click', async () => {
    const payload = {
      mode: document.getElementById('setting-mode').value,
      timezone: document.getElementById('setting-timezone').value,
      locale: document.getElementById('setting-locale').value,
      quiet_hours_start: document.getElementById('setting-quiet-start').value,
      quiet_hours_end: document.getElementById('setting-quiet-end').value
    };

    try {
      const res = await fetch('/v1/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        alert('Settings saved successfully!');
        await loadStats();
      }
    } catch (err) {
      alert('Error saving settings: ' + err.message);
    }
  });

  document.getElementById('btn-delete-all-data').addEventListener('click', async () => {
    if (confirm('CRITICAL ACTION: This will erase all tasks, messages, tokens, and audit logs per privacy policies. Proceed?')) {
      const res = await fetch('/v1/me/data', { method: 'DELETE' });
      if (res.ok) {
        alert('All data has been completely erased.');
        await loadAllData();
      }
    }
  });

  document.getElementById('btn-copy-ics').addEventListener('click', () => {
    const icsUrl = `${window.location.origin}/v1/calendar/feed.ics`;
    navigator.clipboard.writeText(icsUrl).then(() => {
      alert(`Calendar Feed URL copied!\n\n${icsUrl}\n\nAdd this URL in Google Calendar or Apple Calendar as an external calendar subscription.`);
    });
  });

  document.getElementById('btn-refresh-inbox').addEventListener('click', loadInbox);
  
  const btnApproveAll = document.getElementById('btn-auto-approve-all');
  if (btnApproveAll) {
    btnApproveAll.addEventListener('click', async () => {
      const res = await fetch('/v1/confirmations');
      const cards = await res.json();
      for (const c of cards) {
        await fetch(`/v1/confirmations/${c.id}/accept`, { method: 'POST' });
      }
      await loadAllData();
      alert('All items automatically added to your calendar!');
    });
  }

  document.getElementById('btn-refresh-audit').addEventListener('click', loadAuditLogs);
  document.getElementById('filter-task-status').addEventListener('change', loadTasks);
}

// ----------------- Quick Add Modal -----------------

function initModal() {
  const modal = document.getElementById('modal-quick-task');
  const btnOpen = document.getElementById('btn-quick-ingest');
  const closes = document.querySelectorAll('.modal-close');
  const btnSubmit = document.getElementById('modal-btn-submit');

  btnOpen.addEventListener('click', () => modal.classList.remove('hidden'));
  closes.forEach(c => c.addEventListener('click', () => modal.classList.add('hidden')));

  btnSubmit.addEventListener('click', async () => {
    const title = document.getElementById('modal-title').value.trim();
    const due = document.getElementById('modal-due').value;
    const type = document.getElementById('modal-type').value;

    if (!title) {
      alert('Please enter a task title');
      return;
    }

    try {
      await fetch('/v1/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title,
          due_at: due ? new Date(due).toISOString() : null,
          type: type
        })
      });
      modal.classList.add('hidden');
      document.getElementById('modal-title').value = '';
      await loadAllData();
    } catch (err) {
      alert('Error creating task: ' + err.message);
    }
  });
}

// ----------------- One-Time Password Authentication -----------------

function handleOAuthRedirectNotice() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('gcal') === 'connected') {
    window.history.replaceState({}, '', '/');
    setTimeout(() => {
      alert('✅ Google Calendar connected! All new deadlines will now sync with Google Calendar email & popup notifications.');
      switchTab('connectors');
    }, 400);
  } else if (params.get('gcal_error')) {
    const err = params.get('gcal_error');
    window.history.replaceState({}, '', '/');
    setTimeout(() => alert('Google Calendar OAuth error: ' + err), 400);
  }
}

async function checkAuthSession() {
  const gate = document.getElementById('auth-gate');
  try {
    const res = await fetch('/v1/auth/me');
    if (res.ok) {
      currentUser = await res.json();
      applyAuthenticatedUser(currentUser);
      if (gate) gate.classList.add('hidden');
      return true;
    }
  } catch (e) {
    console.error('Auth check failed:', e);
  }
  if (gate) {
    gate.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  }
  return false;
}

function applyAuthenticatedUser(user) {
  const name = user.full_name || user.email.split('@')[0];
  const role = (user.role || 'student').toUpperCase();
  const avatar = document.getElementById('profile-avatar');
  const pName = document.getElementById('profile-name');
  const pRole = document.getElementById('profile-role');
  const navFacLabel = document.getElementById('nav-faculty-label');
  const facComposer = document.getElementById('faculty-composer-card');

  if (avatar) avatar.innerText = name.charAt(0).toUpperCase();
  if (pName) pName.innerText = name;
  if (pRole) pRole.innerText = role;
  if (navFacLabel) navFacLabel.innerText = user.role === 'faculty' ? 'Faculty Portal' : 'Faculty Notices';

  if (facComposer) {
    if (user.role === 'faculty') {
      facComposer.classList.remove('hidden');
      loadStudentsForFaculty();
    } else {
      facComposer.classList.add('hidden');
    }
  }
}

function fillDemoLogin(email, password) {
  document.getElementById('auth-email').value = email;
  document.getElementById('auth-password').value = password;
  setAuthMode('login');
}

function setAuthMode(mode) {
  authMode = mode;
  const tabLogin = document.getElementById('auth-tab-login');
  const tabReg = document.getElementById('auth-tab-register');
  const regFields = document.getElementById('auth-register-fields');
  const submitBtn = document.getElementById('auth-submit-btn');
  const errBox = document.getElementById('auth-error');
  if (errBox) errBox.classList.add('hidden');

  if (mode === 'login') {
    tabLogin.className = 'py-2 rounded-lg bg-white text-black transition';
    tabReg.className = 'py-2 rounded-lg text-zinc-400 hover:text-white transition';
    regFields.classList.add('hidden');
    submitBtn.innerText = 'Sign In Once & Continue →';
  } else {
    tabReg.className = 'py-2 rounded-lg bg-white text-black transition';
    tabLogin.className = 'py-2 rounded-lg text-zinc-400 hover:text-white transition';
    regFields.classList.remove('hidden');
    submitBtn.innerText = 'Create Account & Sign In →';
  }
}

function initAuthGate() {
  const tabLogin = document.getElementById('auth-tab-login');
  const tabReg = document.getElementById('auth-tab-register');
  const form = document.getElementById('auth-form');
  const btnLogout = document.getElementById('btn-logout');

  if (tabLogin) tabLogin.addEventListener('click', () => setAuthMode('login'));
  if (tabReg) tabReg.addEventListener('click', () => setAuthMode('register'));

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-email').value.trim();
      const password = document.getElementById('auth-password').value;
      const errBox = document.getElementById('auth-error');
      const submitBtn = document.getElementById('auth-submit-btn');
      errBox.classList.add('hidden');
      submitBtn.disabled = true;

      try {
        const endpoint = authMode === 'login' ? '/v1/auth/login' : '/v1/auth/register';
        const body = authMode === 'login'
          ? { email, password }
          : {
              email,
              password,
              full_name: document.getElementById('auth-name').value.trim(),
              role: document.getElementById('auth-role').value,
            };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) {
          errBox.innerText = data.detail || 'Authentication failed.';
          errBox.classList.remove('hidden');
        } else {
          if (data.access_token) {
            localStorage.setItem('uda_token', data.access_token);
          }
          currentUser = data.user;
          applyAuthenticatedUser(currentUser);
          document.getElementById('auth-gate').classList.add('hidden');
          await loadAllData();
        }
      } catch (err) {
        errBox.innerText = 'Network error: ' + err.message;
        errBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      localStorage.removeItem('uda_token');
      await fetch('/v1/auth/logout', { method: 'POST' });
      currentUser = null;
      document.getElementById('auth-gate').classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons();
    });
  }
}

// ----------------- Google Calendar Modal & Actions -----------------

function openGCalModal() {
  const modal = document.getElementById('modal-configure-gcal');
  const redirectEl = document.getElementById('gcal-redirect-uri');
  const statusEl = document.getElementById('gcal-modal-status');
  if (redirectEl) redirectEl.innerText = `${window.location.origin}/v1/calendar/google/oauth/callback`;
  if (statusEl) statusEl.classList.add('hidden');
  if (modal) modal.classList.remove('hidden');
}

function initGCalModal() {
  const modal = document.getElementById('modal-configure-gcal');
  if (!modal) return;
  document.querySelectorAll('.gcal-modal-close').forEach(btn => {
    btn.addEventListener('click', () => modal.classList.add('hidden'));
  });

  const btnOAuth = document.getElementById('gcal-btn-oauth');
  if (btnOAuth) {
    btnOAuth.addEventListener('click', async () => {
      const clientId = document.getElementById('gcal-client-id').value.trim();
      const clientSecret = document.getElementById('gcal-client-secret').value.trim();
      const statusEl = document.getElementById('gcal-modal-status');
      statusEl.classList.add('hidden');
      try {
        const res = await fetch('/v1/calendar/google/oauth/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: clientId, client_secret: clientSecret }),
        });
        const data = await res.json();
        if (!res.ok) {
          statusEl.className = 'text-xs p-2.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30';
          statusEl.innerText = data.detail || 'Could not start Google OAuth.';
          statusEl.classList.remove('hidden');
        } else if (data.auth_url) {
          window.location.href = data.auth_url;
        }
      } catch (e) {
        alert('Error: ' + e.message);
      }
    });
  }

  const btnSave = document.getElementById('gcal-btn-save');
  if (btnSave) {
    btnSave.addEventListener('click', async () => {
      const clientId = document.getElementById('gcal-client-id').value.trim();
      const clientSecret = document.getElementById('gcal-client-secret').value.trim();
      const refreshToken = document.getElementById('gcal-refresh-token').value.trim();
      const statusEl = document.getElementById('gcal-modal-status');
      btnSave.disabled = true;
      btnSave.innerText = 'Verifying...';
      try {
        const res = await fetch('/v1/calendar/google/configure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }),
        });
        const data = await res.json();
        if (!res.ok) {
          statusEl.className = 'text-xs p-2.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30';
          statusEl.innerText = data.detail || 'Verification failed.';
          statusEl.classList.remove('hidden');
        } else {
          statusEl.className = 'text-xs p-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
          statusEl.innerText = `Connected to ${data.calendar_summary || 'Google Calendar'}!`;
          statusEl.classList.remove('hidden');
          setTimeout(() => {
            modal.classList.add('hidden');
            loadConnectors();
          }, 1000);
        }
      } catch (e) {
        alert('Error: ' + e.message);
      } finally {
        btnSave.disabled = false;
        btnSave.innerText = 'Save Refresh Token';
      }
    });
  }
}

async function syncAllToGoogleCalendar() {
  try {
    const res = await fetch('/v1/calendar/google/sync-all', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) alert(data.detail || 'Sync failed.');
    else {
      alert(`✅ Synced ${data.synced_count}/${data.total_open} open deadlines to Google Calendar with Email & Popup alerts!`);
      await loadTasks();
    }
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

async function viewGoogleCalendarEvents() {
  const panel = document.getElementById('google-calendar-events-panel');
  if (!panel) return;
  try {
    const res = await fetch('/v1/calendar/google/events');
    const data = await res.json();
    panel.classList.remove('hidden');
    if (!data.events || data.events.length === 0) {
      panel.innerHTML = `<p class="text-xs text-zinc-400">No upcoming events in Google Calendar for the next 72 hours.</p>`;
      return;
    }
    panel.innerHTML = `
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-bold text-white">Upcoming Google Calendar Events (Next 72h)</h4>
        <button onclick="document.getElementById('google-calendar-events-panel').classList.add('hidden')" class="text-xs text-zinc-400 hover:text-white">Hide</button>
      </div>
      <div class="space-y-2">
        ${data.events.map(ev => `
          <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/[0.06] text-xs">
            <span class="font-semibold text-white truncate pr-3">${ev.summary}</span>
            <span class="font-mono text-zinc-400 shrink-0">${ev.start ? new Date(ev.start).toLocaleString() : 'TBD'}</span>
          </div>
        `).join('')}
      </div>
    `;
  } catch (e) {
    alert('Error fetching events: ' + e.message);
  }
}

async function disconnectGoogleCalendar() {
  if (!confirm('Disconnect Google Calendar and fall back to local .ics feed?')) return;
  await fetch('/v1/calendar/google/disconnect', { method: 'DELETE' });
  const panel = document.getElementById('google-calendar-events-panel');
  if (panel) panel.classList.add('hidden');
  await loadConnectors();
}

// ----------------- Faculty-to-Student Communication Hub -----------------

async function loadStudentsForFaculty() {
  const sel = document.getElementById('fac-target');
  if (!sel) return;
  try {
    const res = await fetch('/v1/faculty/students');
    if (!res.ok) return;
    const students = await res.json();
    sel.innerHTML = `<option value="all">All Students (Broadcast)</option>` +
      students.map(s => `<option value="${s.email}">${s.full_name} (${s.email})</option>`).join('');
  } catch (e) {
    console.error('Failed to load students:', e);
  }
}

async function loadAnnouncements() {
  const feed = document.getElementById('faculty-announcements-list');
  const homePreview = document.getElementById('home-faculty-preview');
  try {
    const res = await fetch('/v1/announcements');
    if (!res.ok) return;
    const list = await res.json();

    if (homePreview) {
      if (!list.length) {
        homePreview.innerHTML = `<p class="text-zinc-500 py-3">No faculty notices yet.</p>`;
      } else {
        homePreview.innerHTML = list.slice(0, 4).map(a => `
          <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
            <div class="min-w-0 pr-3">
              <p class="text-xs font-semibold text-white truncate">[${a.course_code}] ${a.title}</p>
              <p class="text-[11px] text-zinc-500 truncate">From ${a.faculty_name} • ${a.message}</p>
            </div>
            <span class="text-[10px] font-mono text-zinc-400 shrink-0">${a.due_at ? new Date(a.due_at).toLocaleDateString() : 'Notice'}</span>
          </div>
        `).join('');
      }
    }

    if (feed) {
      if (!list.length) {
        feed.innerHTML = `
          <div class="obsidian-card text-center py-12 rounded-2xl">
            <i data-lucide="megaphone" class="w-9 h-9 mx-auto text-zinc-400 mb-2"></i>
            <p class="text-sm text-white font-semibold">No faculty announcements yet</p>
            <p class="text-xs text-zinc-500 mt-1">Updates and deadlines shared by your professors will appear here automatically.</p>
          </div>
        `;
      } else {
        feed.innerHTML = list.map(a => `
          <div class="obsidian-card rounded-2xl p-5 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center space-x-2">
                <span class="text-[10px] uppercase font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-white border border-white/15">${a.course_code}</span>
                <span class="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-white/[0.05] text-zinc-300 border border-white/10">${a.priority}</span>
                <span class="text-xs text-zinc-400">From <b class="text-white">${a.faculty_name}</b></span>
              </div>
              <span class="text-[11px] font-mono text-zinc-500">${a.created_at ? new Date(a.created_at).toLocaleString() : ''}</span>
            </div>
            <h4 class="text-base font-bold text-white">${a.title}</h4>
            <p class="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">${a.message}</p>
            <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.06] text-[11px] text-zinc-400">
              <span>Target: <b class="text-zinc-200">${a.target_student_email}</b></span>
              ${a.due_at ? `<span>📅 Deadline: <b class="text-emerald-300">${new Date(a.due_at).toLocaleString()}</b></span>` : ''}
              <span>👥 Notified: <b class="text-zinc-200">${a.students_notified}</b> student(s)</span>
            </div>
          </div>
        `).join('');
      }
      if (window.lucide) window.lucide.createIcons();
    }
  } catch (e) {
    console.error('Error loading announcements:', e);
  }
}

function initFacultyPortal() {
  const btnRefresh = document.getElementById('btn-refresh-announcements');
  if (btnRefresh) btnRefresh.addEventListener('click', loadAnnouncements);

  const btnSend = document.getElementById('btn-faculty-send');
  if (btnSend) {
    btnSend.addEventListener('click', async () => {
      const title = document.getElementById('fac-title').value.trim();
      const message = document.getElementById('fac-message').value.trim();
      const course_code = document.getElementById('fac-course').value.trim() || 'General';
      const target_student_email = document.getElementById('fac-target').value;
      const priority = document.getElementById('fac-priority').value;
      const dueRaw = document.getElementById('fac-due').value;
      const statusEl = document.getElementById('fac-status-msg');

      if (!title || !message) {
        alert('Please enter both a notice title and message for students.');
        return;
      }

      btnSend.disabled = true;
      statusEl.innerText = 'Sending announcement & syncing calendars...';
      try {
        const res = await fetch('/v1/faculty/announce', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            message,
            course_code,
            target_student_email,
            priority,
            due_at: dueRaw ? new Date(dueRaw).toISOString() : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          statusEl.className = 'text-xs text-rose-400';
          statusEl.innerText = data.detail || 'Failed to send announcement.';
        } else {
          statusEl.className = 'text-xs text-emerald-400';
          statusEl.innerText = `✅ Sent to ${data.students_notified} student(s) • ${data.tasks_created} calendar task(s) created.`;
          document.getElementById('fac-title').value = '';
          document.getElementById('fac-message').value = '';
          document.getElementById('fac-due').value = '';
          await loadAllData();
        }
      } catch (e) {
        statusEl.className = 'text-xs text-rose-400';
        statusEl.innerText = 'Error: ' + e.message;
      } finally {
        btnSend.disabled = false;
      }
    });
  }
}
