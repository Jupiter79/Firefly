'use strict';

const state = {
  guilds: [],
  presets: [],
  charts: {},
  socket: null,
};

const $ = (id) => document.getElementById(id);
const toast = (msg, isErr = false) => {
  const el = $('toast');
  el.textContent = msg;
  el.style.borderColor = isErr ? '#ef4444' : '#10b981';
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
};

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  if (res.status === 401) {
    $('loginOverlay').classList.remove('hidden');
    throw new Error('Authentication required');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function fmtUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderChart(key, canvasId, config) {
  if (state.charts[key]) state.charts[key].destroy();
  const ctx = $(canvasId)?.getContext('2d');
  if (!ctx || typeof Chart === 'undefined') return;
  state.charts[key] = new Chart(ctx, config);
}

async function loadOverview() {
  const data = await api('/api/overview');
  $('botTag').textContent = data.bot.tag || 'Firefly';
  if (data.bot.avatar) $('botAvatar').src = data.bot.avatar;
  $('pillVersion').textContent = `v${data.bot.version}`;
  $('livePing').textContent = `${data.bot.ping} ms`;

  $('kpiGuilds').textContent = data.totals.guilds.toLocaleString();
  $('kpiMembers').textContent = data.totals.totalMembers.toLocaleString();
  $('kpiPremium').textContent = data.totals.premiumGuilds.toLocaleString();
  $('kpiCmd24').textContent = data.totals.commands24h.toLocaleString();
  $('kpiCmd7').textContent = data.totals.commands7d.toLocaleString();
  $('kpiCmdTotal').textContent = data.totals.commandsTotal.toLocaleString();
  $('kpiGiveaways').textContent = data.totals.activeGiveaways.toLocaleString();
  $('kpiUptime').textContent = fmtUptime(data.bot.uptimeMs);

  const opts = {
    responsive: true,
    plugins: { legend: { labels: { color: '#cbd5e1' } } },
    scales: {
      x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' }, beginAtZero: true },
    },
  };

  renderChart('growth', 'chartGrowth', {
    type: 'line',
    data: {
      labels: data.charts.guildGrowth.map((r) => new Date(r.timestamp).toLocaleDateString()),
      datasets: [{ label: 'Guilds', data: data.charts.guildGrowth.map((r) => r.guildCount), borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.18)', fill: true, tension: 0.3 }],
    },
    options: opts,
  });

  renderChart('daily', 'chartDaily', {
    type: 'bar',
    data: {
      labels: data.charts.dailyCommands.map((r) => r.day.slice(5)),
      datasets: [{ label: 'Commands', data: data.charts.dailyCommands.map((r) => r.count), backgroundColor: '#10b981' }],
    },
    options: opts,
  });

  renderChart('topCmd', 'chartTopCmd', {
    type: 'bar',
    data: {
      labels: data.charts.topCommands.map((r) => '/' + r.name),
      datasets: [{ label: 'Uses', data: data.charts.topCommands.map((r) => r.count), backgroundColor: '#f59e0b' }],
    },
    options: { ...opts, indexAxis: 'y' },
  });

  renderChart('sizes', 'chartSizes', {
    type: 'doughnut',
    data: {
      labels: Object.keys(data.charts.guildSizeBuckets),
      datasets: [{ data: Object.values(data.charts.guildSizeBuckets), backgroundColor: ['#64748b', '#38bdf8', '#6366f1', '#10b981', '#f59e0b'] }],
    },
    options: { responsive: true, plugins: { legend: { position: 'right', labels: { color: '#cbd5e1' } } } },
  });

  renderChart('langs', 'chartLangs', {
    type: 'bar',
    data: {
      labels: data.charts.languageDistribution.map((r) => r.code),
      datasets: [{ label: 'Guilds', data: data.charts.languageDistribution.map((r) => r.count), backgroundColor: '#8b5cf6' }],
    },
    options: opts,
  });

  renderChart('admin', 'chartAdmin', {
    type: 'pie',
    data: {
      labels: ['Admin Perm', 'Limited Perm'],
      datasets: [{ data: [data.charts.adminPermRatio.admin, data.charts.adminPermRatio.noAdmin], backgroundColor: ['#10b981', '#ef4444'] }],
    },
    options: { responsive: true, plugins: { legend: { position: 'right', labels: { color: '#cbd5e1' } } } },
  });
}

async function loadGuilds() {
  state.guilds = await api('/api/guilds');
  renderGuildsTable();
}

function renderGuildsTable() {
  const q = $('guildSearch').value.trim().toLowerCase();
  const filter = $('guildFilter').value;
  const rows = state.guilds.filter((g) => {
    if (filter === 'premium' && !g.premium) return false;
    if (filter === 'free' && g.premium) return false;
    if (!q) return true;
    return g.name.toLowerCase().includes(q) || g.id.includes(q) || String(g.owner).toLowerCase().includes(q);
  });

  $('guildsTable').innerHTML = rows.map((g) => `
    <tr>
      <td><div class="guild-cell">${g.icon ? `<img class="guild-icon" src="${escapeHtml(g.icon)}" />` : `<div class="guild-icon"></div>`}<strong>${escapeHtml(g.name)}</strong></div></td>
      <td class="muted">${escapeHtml(g.id)}</td>
      <td>${g.memberCount.toLocaleString()}</td>
      <td>${escapeHtml(g.language)}</td>
      <td><span class="badge ${g.adminPerm ? 'badge-ok' : 'badge-no'}">${g.adminPerm ? 'Yes' : 'No'}</span></td>
      <td>${g.premium ? `<span class="badge badge-prem">💎 ${escapeHtml(g.premiumType || 'lifetime')}</span>` : `<span class="badge badge-free">Free</span>`}</td>
      <td>
        ${g.premium
          ? `<button class="btn btn-danger btn-sm" onclick="togglePremium('${g.id}', false)">Revoke</button>`
          : `<button class="btn btn-amber btn-sm" onclick="togglePremium('${g.id}', true, 'lifetime')">Lifetime</button>
             <button class="btn btn-ghost btn-sm" onclick="togglePremium('${g.id}', true, 'timed', 30)">+30d</button>`}
      </td>
    </tr>
  `).join('');
}

window.togglePremium = async (guildId, premium, type = 'lifetime', days = null) => {
  try {
    await api(`/api/guilds/${guildId}/premium`, {
      method: 'POST',
      body: JSON.stringify({ premium, type, days }),
    });
    toast(premium ? `Granted ${type} premium!` : 'Premium revoked.');
    await Promise.all([loadGuilds(), loadOverview()]);
  } catch (err) {
    toast(err.message, true);
  }
};

function updatePreview() {
  $('dpStripe').style.background = $('bcColor').value || '#F59E0B';
  $('dpTitle').textContent = $('bcTitle').value || 'Title preview';
  $('dpDesc').textContent = ($('bcMessage').value || 'Message preview...').replaceAll('{{supportURL}}', 'https://discord.gg/yd5fQWxUrC');
  $('dpFooter').textContent = $('bcFooter').value || '';
}

async function loadBroadcast() {
  const [presets, history, status] = await Promise.all([
    api('/api/broadcast/presets'),
    api('/api/broadcast/history'),
    api('/api/broadcast/status'),
  ]);
  state.presets = presets;
  $('bcPreset').innerHTML = presets.map((p) => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)}</option>`).join('');
  if (presets.length && !$('bcTitle').value) applyPreset(presets[0].slug);

  $('bcHistoryTable').innerHTML = history.map((h) => `
    <tr>
      <td class="muted">${new Date(h.created_at).toLocaleString()}</td>
      <td>${escapeHtml(h.title)}</td>
      <td>${escapeHtml(h.target_mode)}</td>
      <td>${h.sent_count} / ${h.failed_count} / ${h.skipped_count}</td>
    </tr>
  `).join('') || '<tr><td colspan="4" class="muted">No broadcasts sent yet.</td></tr>';

  updateBroadcastProgress(status);
}

function applyPreset(slug) {
  const p = state.presets.find((x) => x.slug === slug);
  if (!p) return;
  $('bcTitle').value = p.title;
  $('bcMessage').value = p.message;
  $('bcColor').value = p.color || '#F59E0B';
  $('bcFooter').value = p.footer || 'Firefly Bot';
  updatePreview();
}

function updateBroadcastProgress(st) {
  if (!st || (!st.running && !st.finishedAt)) return;
  $('bcProgressWrap').classList.remove('hidden');
  const pct = st.total > 0 ? Math.round((st.processed / st.total) * 100) : 0;
  $('bcProgressFill').style.width = `${pct}%`;
  $('bcProgressText').textContent = `${st.dryRun ? '[DRY RUN] ' : ''}${st.processed}/${st.total} (${pct}%) — Sent: ${st.sent}, Failed: ${st.failed}, Skipped: ${st.skipped}`;
  $('btnBcCancel').classList.toggle('hidden', !st.running);
}

async function loadBansAndTeam() {
  const [bans, team] = await Promise.all([api('/api/bans'), api('/api/team')]);
  $('bansTable').innerHTML = bans.map((b) => `
    <tr>
      <td>${escapeHtml(b.user_id)}</td>
      <td>${escapeHtml(b.reason)}</td>
      <td>${b.permanent ? '✅' : '❌'}</td>
      <td><button class="btn btn-ghost btn-sm" onclick="unbanUser('${b.user_id}')">Unban</button></td>
    </tr>
  `).join('') || '<tr><td colspan="4" class="muted">No bans.</td></tr>';

  $('teamTable').innerHTML = team.map((t) => `
    <tr>
      <td>${escapeHtml(t.user_id)}</td>
      <td>${escapeHtml(t.note || '')}</td>
      <td><span class="badge badge-prem">${escapeHtml(t.rank)}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="removeTeam('${t.user_id}')">Remove</button></td>
    </tr>
  `).join('');
}

window.unbanUser = async (id) => {
  await api(`/api/bans/${id}`, { method: 'DELETE' });
  toast('Ban removed.');
  loadBansAndTeam();
};
window.removeTeam = async (id) => {
  await api(`/api/team/${id}`, { method: 'DELETE' });
  toast('Team member removed.');
  loadBansAndTeam();
};

function appendLogs(entries) {
  const term = $('logTerminal');
  for (const e of entries) {
    const line = document.createElement('div');
    line.className = 'log-line';
    const time = new Date(e.timestamp).toLocaleTimeString();
    line.innerHTML = `<span class="log-time">${time}</span><span class="log-code code-${e.code}">[${e.code}]</span>${escapeHtml(e.msg)}`;
    term.appendChild(line);
  }
  while (term.children.length > 400) term.removeChild(term.firstChild);
  term.scrollTop = term.scrollHeight;
}

function connectSocket() {
  if (state.socket) state.socket.disconnect();
  const socket = io({ withCredentials: true });
  state.socket = socket;

  socket.on('newLog', (payload) => {
    if (Array.isArray(payload.commands)) appendLogs(payload.commands);
  });
  socket.on('newStats', (s) => {
    $('pillCpu').textContent = `CPU ${s.cpuUsedPercentage}%`;
    $('pillRam').textContent = `RAM ${s.memory.usedPercentage}%`;
    $('livePing').textContent = `${s.ping} ms`;
    $('kpiUptime').textContent = fmtUptime(s.uptimeMs);
  });
  socket.on('broadcastProgress', (st) => updateBroadcastProgress(st));
}

async function initApp() {
  try {
    await api('/api/session');
    $('loginOverlay').classList.add('hidden');
    await Promise.all([loadOverview(), loadGuilds(), loadBroadcast(), loadBansAndTeam()]);
    connectSocket();
  } catch {
    $('loginOverlay').classList.remove('hidden');
  }
}

// Event bindings
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    $(`tab-${tab}`).classList.add('active');
    $('pageTitle').textContent = btn.textContent.replace(/^[^\w]+/, '').trim();
  });
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ password: $('loginPassword').value }) });
    $('loginError').textContent = '';
    initApp();
  } catch (err) {
    $('loginError').textContent = err.message;
  }
});

$('btnRefresh').addEventListener('click', () => Promise.all([loadOverview(), loadGuilds(), loadBroadcast(), loadBansAndTeam()]).then(() => toast('Refreshed!')));
$('guildSearch').addEventListener('input', renderGuildsTable);
$('guildFilter').addEventListener('change', renderGuildsTable);

$('btnGenTokens').addEventListener('click', async () => {
  const res = await api('/api/premium/tokens/generate', { method: 'POST', body: JSON.stringify({ count: 5 }) });
  $('tokenBox').classList.remove('hidden');
  $('tokenBox').innerHTML = '<strong>Generated Tokens:</strong><br>' + res.tokens.map((t) => escapeHtml(t.token)).join('<br>');
  toast('Generated 5 premium tokens!');
});

$('bcPreset').addEventListener('change', (e) => applyPreset(e.target.value));
$('bcTarget').addEventListener('change', (e) => $('bcSingleFields').classList.toggle('hidden', e.target.value !== 'single'));
['bcTitle', 'bcMessage', 'bcColor', 'bcFooter'].forEach((id) => $(id).addEventListener('input', updatePreview));

$('btnBcSend').addEventListener('click', async () => {
  const targetMode = $('bcTarget').value;
  const dryRun = $('bcDryRun').checked;
  if (!dryRun && targetMode !== 'single') {
    if (!confirm(`Send this message to ${targetMode.toUpperCase()} guilds for REAL?`)) return;
  }
  try {
    const res = await api('/api/broadcast/send', {
      method: 'POST',
      body: JSON.stringify({
        targetMode,
        guildId: $('bcGuildId').value.trim(),
        channelId: $('bcChannelId').value.trim(),
        title: $('bcTitle').value,
        message: $('bcMessage').value,
        color: $('bcColor').value,
        footer: $('bcFooter').value,
        presetSlug: $('bcPreset').value,
        dryRun,
      }),
    });
    updateBroadcastProgress(res.broadcast);
    toast(dryRun ? 'Dry run finished!' : 'Broadcast started/finished!');
    if (!dryRun) loadBroadcast();
  } catch (err) {
    toast(err.message, true);
  }
});

$('btnBcCancel').addEventListener('click', async () => {
  await api('/api/broadcast/cancel', { method: 'POST' });
  toast('Cancel requested.');
});

$('btnBcSavePreset').addEventListener('click', async () => {
  const name = prompt('Preset name:');
  if (!name) return;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await api('/api/broadcast/presets', {
    method: 'POST',
    body: JSON.stringify({
      slug,
      name,
      title: $('bcTitle').value,
      message: $('bcMessage').value,
      color: $('bcColor').value,
      footer: $('bcFooter').value,
    }),
  });
  toast('Preset saved!');
  loadBroadcast();
});

$('btnClearLogs').addEventListener('click', () => ($('logTerminal').innerHTML = ''));

$('banForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/bans', {
      method: 'POST',
      body: JSON.stringify({ user_id: $('banUserId').value.trim(), reason: $('banReason').value.trim(), permanent: $('banPerm').checked }),
    });
    $('banUserId').value = '';
    $('banReason').value = '';
    toast('User banned!');
    loadBansAndTeam();
  } catch (err) {
    toast(err.message, true);
  }
});

$('teamForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/team', {
      method: 'POST',
      body: JSON.stringify({ user_id: $('teamUserId').value.trim(), note: $('teamNote').value.trim(), rank: $('teamRank').value }),
    });
    $('teamUserId').value = '';
    $('teamNote').value = '';
    toast('Team updated!');
    loadBansAndTeam();
  } catch (err) {
    toast(err.message, true);
  }
});

document.querySelectorAll('[data-action]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const endpoint = btn.dataset.action;
    if (endpoint === '/api/restart' && !confirm('Restart Firefly now?')) return;
    try {
      const res = await api(endpoint, { method: 'POST' });
      $('controlOutput').textContent = res.msg || JSON.stringify(res);
      toast(res.msg || 'Done!');
    } catch (err) {
      $('controlOutput').textContent = `Error: ${err.message}`;
      toast(err.message, true);
    }
  });
});

initApp();
