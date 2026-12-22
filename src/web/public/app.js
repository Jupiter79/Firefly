'use strict';

const RANK_COLORS = {
  superadmin: '#fe019a',
  admin: 'red',
  coadmin: 'orange',
  mod: '#0062ff',
  guest: 'lime',
};

const RANK_LABELS = {
  superadmin: 'superadmin',
  admin: 'admin',
  coadmin: 'Co-Admin',
  mod: 'moderator',
  guest: 'guest',
};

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
  el.style.borderColor = isErr ? '#da3633' : '#238636';
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
};

function confirmAction({ title, body, confirmLabel = 'Confirm', btnClass = 'btn-primary', iconClass = 'fa-solid fa-circle-question' }) {
  return new Promise((resolve) => {
    $('confirmTitle').textContent = title;
    $('confirmBody').innerHTML = body;
    $('confirmIcon').className = iconClass;
    const okBtn = $('confirmOk');
    okBtn.className = `btn ${btnClass}`;
    okBtn.innerHTML = `<i class="fa-solid fa-check"></i> ${escapeHtml(confirmLabel)}`;
    $('confirmModal').classList.remove('hidden');

    const cleanup = (val) => {
      $('confirmModal').classList.add('hidden');
      okBtn.onclick = null;
      $('confirmCancel').onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => cleanup(true);
    $('confirmCancel').onclick = () => cleanup(false);
  });
}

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

async function loadSession() {
  const s = await api('/api/session');
  const el = $('sessionRank');
  const color = s.rankInfo?.color || RANK_COLORS[s.rank] || '#e6edf3';
  el.textContent = s.rankInfo?.fullName || RANK_LABELS[s.rank] || s.rank;
  el.style.color = color;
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
      x: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      y: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' }, beginAtZero: true },
    },
  };

  renderChart('growth', 'chartGrowth', {
    type: 'line',
    data: {
      labels: data.charts.guildGrowth.map((r) => new Date(r.timestamp).toLocaleDateString()),
      datasets: [{ label: 'Guilds', data: data.charts.guildGrowth.map((r) => r.guildCount), borderColor: '#2f81f7', backgroundColor: 'rgba(47,129,247,0.14)', fill: true, tension: 0.25 }],
    },
    options: opts,
  });

  renderChart('daily', 'chartDaily', {
    type: 'bar',
    data: {
      labels: data.charts.dailyCommands.map((r) => r.day.slice(5)),
      datasets: [{ label: 'Commands', data: data.charts.dailyCommands.map((r) => r.count), backgroundColor: '#238636' }],
    },
    options: opts,
  });

  renderChart('topCmd', 'chartTopCmd', {
    type: 'bar',
    data: {
      labels: data.charts.topCommands.map((r) => '/' + r.name),
      datasets: [{ label: 'Uses', data: data.charts.topCommands.map((r) => r.count), backgroundColor: '#d29922' }],
    },
    options: { ...opts, indexAxis: 'y' },
  });

  renderChart('sizes', 'chartSizes', {
    type: 'doughnut',
    data: {
      labels: Object.keys(data.charts.guildSizeBuckets),
      datasets: [{ data: Object.values(data.charts.guildSizeBuckets), backgroundColor: ['#6e7681', '#58a6ff', '#2f81f7', '#238636', '#d29922'] }],
    },
    options: { responsive: true, plugins: { legend: { position: 'right', labels: { color: '#cbd5e1' } } } },
  });

  renderChart('langs', 'chartLangs', {
    type: 'bar',
    data: {
      labels: data.charts.languageDistribution.map((r) => r.code),
      datasets: [{ label: 'Guilds', data: data.charts.languageDistribution.map((r) => r.count), backgroundColor: '#8957e5' }],
    },
    options: opts,
  });

  renderChart('admin', 'chartAdmin', {
    type: 'pie',
    data: {
      labels: ['Admin Perm', 'Limited Perm'],
      datasets: [{ data: [data.charts.adminPermRatio.admin, data.charts.adminPermRatio.noAdmin], backgroundColor: ['#238636', '#da3633'] }],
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

  $('guildsTable').innerHTML = rows.map((g) => {
    let statusBadge = `<span class="badge badge-free">Free</span>`;
    if (g.premium) {
      const exp = g.premiumExpiresAt ? ` (until ${new Date(g.premiumExpiresAt).toLocaleDateString()})` : ' (no expiry)';
      statusBadge = `<span class="badge badge-prem"><i class="fa-solid fa-gem"></i> ${escapeHtml(g.premiumType || 'lifetime')}${escapeHtml(exp)}</span>`;
    }
    const actionsHtml = g.premium
      ? `<button class="btn btn-danger btn-sm" title="Immediately remove Premium perks from this server" onclick="togglePremium('${g.id}', false)"><i class="fa-solid fa-ban"></i> Revoke Premium</button>`
      : `<div class="action-group">
           <button class="btn btn-amber btn-sm" title="Unlock all Premium features permanently (no expiration)" onclick="togglePremium('${g.id}', true, 'lifetime')"><i class="fa-solid fa-infinity"></i> Grant Lifetime Premium</button>
           <button class="btn btn-ghost btn-sm" title="Unlock all Premium features for 30 days (auto-expires)" onclick="togglePremium('${g.id}', true, 'timed', 30)"><i class="fa-solid fa-clock"></i> Grant 30d Premium</button>
         </div>`;

    return `
      <tr>
        <td><div class="guild-cell">${g.icon ? `<img class="guild-icon" src="${escapeHtml(g.icon)}" />` : `<div class="guild-icon"></div>`}<strong>${escapeHtml(g.name)}</strong></div></td>
        <td class="muted">${escapeHtml(g.id)}</td>
        <td>${g.memberCount.toLocaleString()}</td>
        <td>${escapeHtml(g.language)}</td>
        <td><span class="badge ${g.adminPerm ? 'badge-ok' : 'badge-no'}">${g.adminPerm ? 'Yes' : 'No'}</span></td>
        <td>${statusBadge}</td>
        <td>${actionsHtml}</td>
      </tr>
    `;
  }).join('');
}

window.togglePremium = async (guildId, premium, type = 'lifetime', days = null) => {
  const guild = state.guilds.find((g) => g.id === guildId);
  const guildName = guild ? escapeHtml(guild.name) : guildId;

  let title;
  let body;
  let confirmLabel;
  let btnClass;
  let iconClass;

  if (!premium) {
    title = 'Revoke Server Premium';
    body = `Are you sure you want to <strong>revoke Premium</strong> from <strong>${guildName}</strong> (<code>${escapeHtml(guildId)}</code>)?<br><br>This immediately disables Canvas rank cards, custom embed colors, level-up roles, and unlimited limits.`;
    confirmLabel = 'Revoke Premium';
    btnClass = 'btn-danger';
    iconClass = 'fa-solid fa-triangle-exclamation';
  } else if (type === 'timed') {
    title = `Grant ${days}-Day Premium`;
    body = `Activate <strong>${days} Days of Firefly Premium</strong> on <strong>${guildName}</strong> (<code>${escapeHtml(guildId)}</code>)?<br><br>Unlocks <code>/rank</code>, <code>/config color</code>, <code>/config levelrole</code>, unlimited giveaways, custom commands &amp; reaction roles for ${days} days.`;
    confirmLabel = `Grant ${days}d Premium`;
    btnClass = 'btn-primary';
    iconClass = 'fa-solid fa-clock';
  } else {
    title = 'Grant Lifetime Premium';
    body = `Activate <strong>Lifetime Firefly Premium</strong> on <strong>${guildName}</strong> (<code>${escapeHtml(guildId)}</code>)?<br><br>Unlocks all Premium features permanently without expiration.`;
    confirmLabel = 'Grant Lifetime Premium';
    btnClass = 'btn-amber';
    iconClass = 'fa-solid fa-gem';
  }

  const ok = await confirmAction({ title, body, confirmLabel, btnClass, iconClass });
  if (!ok) return;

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
  const imgUrl = $('bcImageUrl').value.trim();
  const imgEl = $('dpImage');
  if (/^https?:\/\//i.test(imgUrl)) {
    imgEl.src = imgUrl;
    imgEl.classList.remove('hidden');
  } else {
    imgEl.removeAttribute('src');
    imgEl.classList.add('hidden');
  }
}

async function loadBroadcast() {
  const [presets, history, status] = await Promise.all([
    api('/api/broadcast/presets'),
    api('/api/broadcast/history'),
    api('/api/broadcast/status'),
  ]);
  const prevSlug = $('bcPreset').value;
  state.presets = presets;
  $('bcPreset').innerHTML = presets.map((p) => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)}</option>`).join('');
  if (prevSlug && presets.some((p) => p.slug === prevSlug)) {
    $('bcPreset').value = prevSlug;
  }
  updatePreview();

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
  $('bcImageUrl').value = p.image_url || '';
  updatePreview();
}

let bcPollTimer = null;

function updateBroadcastProgress(st) {
  if (!st || (!st.running && !st.finishedAt)) return;
  $('bcProgressWrap').classList.remove('hidden');
  const pct = st.total > 0 ? Math.round((st.processed / st.total) * 100) : 0;
  $('bcProgressFill').style.width = `${pct}%`;
  const devInfo = st.dryRun ? ` | Dev Channel: ${st.devMessageSent ? 'Sent' : 'Failed'}` : '';
  const etaInfo = st.running && st.etaSeconds > 0 ? ` | ETA ~${st.etaSeconds}s` : '';
  const curInfo = st.running && st.currentGuild ? ` | Current: ${st.currentGuild}` : '';
  const rlInfo = st.rateLimitWaits > 0 ? ` | 429 Waits: ${st.rateLimitWaits}` : '';
  $('bcProgressText').textContent = `${st.dryRun ? '[DRY RUN] ' : ''}${st.processed}/${st.total} (${pct}%) — Sent: ${st.sent}, Failed: ${st.failed}, Skipped: ${st.skipped}${etaInfo}${curInfo}${rlInfo}${devInfo}`;
  $('btnBcCancel').classList.toggle('hidden', !st.running);

  if (Array.isArray(st.recentFeed)) {
    const feedEl = $('bcLiveFeed');
    feedEl.innerHTML = st.recentFeed.map((item) => {
      let icon = '<i class="fa-solid fa-circle-check" style="color:#3fb950"></i>';
      if (item.status === 'failed') icon = '<i class="fa-solid fa-circle-xmark" style="color:#f85149"></i>';
      else if (item.status === 'skipped') icon = '<i class="fa-solid fa-forward" style="color:#8b949e"></i>';
      else if (item.status === 'rate_limited') icon = '<i class="fa-solid fa-hourglass-half" style="color:#d29922"></i>';
      const t = new Date(item.time).toLocaleTimeString();
      return `<div class="log-line"><span class="log-time">${t}</span>${icon} <strong>${escapeHtml(item.guild)}</strong> <span class="muted">(${escapeHtml(item.channel)})</span> — ${escapeHtml(item.detail)}</div>`;
    }).join('');
    feedEl.scrollTop = feedEl.scrollHeight;
  }

  if (st.running && !bcPollTimer) {
    bcPollTimer = setInterval(async () => {
      try {
        const latest = await api('/api/broadcast/status');
        updateBroadcastProgress(latest);
        if (!latest.running) {
          clearInterval(bcPollTimer);
          bcPollTimer = null;
          loadBroadcast();
        }
      } catch {
        clearInterval(bcPollTimer);
        bcPollTimer = null;
      }
    }, 1500);
  } else if (!st.running && bcPollTimer) {
    clearInterval(bcPollTimer);
    bcPollTimer = null;
  }
}

async function loadBansAndTeam() {
  const [bans, team] = await Promise.all([api('/api/bans'), api('/api/team')]);
  $('bansTable').innerHTML = bans.map((b) => `
    <tr>
      <td>${escapeHtml(b.user_id)}</td>
      <td>${escapeHtml(b.reason)}</td>
      <td>${b.permanent ? '<i class="fa-solid fa-check" style="color:#3fb950"></i>' : '<i class="fa-solid fa-xmark" style="color:#8b949e"></i>'}</td>
      <td><button class="btn btn-ghost btn-sm" onclick="unbanUser('${b.user_id}')"><i class="fa-solid fa-trash"></i> Unban</button></td>
    </tr>
  `).join('') || '<tr><td colspan="4" class="muted">No bans.</td></tr>';

  $('teamTable').innerHTML = team.map((t) => {
    const color = RANK_COLORS[t.rank] || '#e6edf3';
    const label = RANK_LABELS[t.rank] || t.rank;
    return `
      <tr>
        <td>${escapeHtml(t.user_id)}</td>
        <td>${escapeHtml(t.note || '')}</td>
        <td><span class="badge" style="color:${color};border-color:${color};background:rgba(255,255,255,0.03)">${escapeHtml(label)}</span></td>
        <td><button class="btn btn-ghost btn-sm" onclick="removeTeam('${t.user_id}')"><i class="fa-solid fa-user-minus"></i> Remove</button></td>
      </tr>
    `;
  }).join('');
}

window.unbanUser = async (id) => {
  const ok = await confirmAction({
    title: 'Remove Ban',
    body: `Remove global bot ban for user <code>${escapeHtml(id)}</code>?`,
    confirmLabel: 'Unban',
    btnClass: 'btn-primary',
  });
  if (!ok) return;
  await api(`/api/bans/${id}`, { method: 'DELETE' });
  toast('Ban removed.');
  loadBansAndTeam();
};

window.removeTeam = async (id) => {
  const ok = await confirmAction({
    title: 'Remove Team Member',
    body: `Remove user <code>${escapeHtml(id)}</code> from the Firefly team?`,
    confirmLabel: 'Remove',
    btnClass: 'btn-danger',
  });
  if (!ok) return;
  await api(`/api/team/${id}`, { method: 'DELETE' });
  toast('Team member removed.');
  loadBansAndTeam();
};

const LOG_CODE_LABELS = {
  1: 'CMD',
  2: 'EVT',
  3: 'DM',
  4: 'ERR',
  5: 'ADM',
  6: 'SYS',
};

function appendLogs(entries) {
  const term = $('logTerminal');
  for (const e of entries) {
    const line = document.createElement('div');
    line.className = 'log-line';
    const time = new Date(e.timestamp).toLocaleTimeString();
    const label = LOG_CODE_LABELS[e.code] || e.code;
    line.innerHTML = `<span class="log-time">${time}</span><span class="log-code code-${e.code}">[${e.code} ${label}]</span>${escapeHtml(e.msg)}`;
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
    $('pillCpu').textContent = `${s.cpuUsedPercentage}%`;
    $('pillRam').textContent = `${s.memory.usedPercentage}%`;
    $('livePing').textContent = `${s.ping} ms`;
    $('kpiUptime').textContent = fmtUptime(s.uptimeMs);
  });
  socket.on('broadcastProgress', (st) => updateBroadcastProgress(st));
}

async function initApp() {
  try {
    await loadSession();
    $('loginOverlay').classList.add('hidden');
    await Promise.all([loadOverview(), loadGuilds(), loadBroadcast(), loadBansAndTeam()]);
    connectSocket();
  } catch {
    $('loginOverlay').classList.remove('hidden');
  }
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    $(`tab-${tab}`).classList.add('active');
    $('pageTitle').textContent = btn.textContent.trim();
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
  const ok = await confirmAction({
    title: 'Generate Premium Tokens',
    body: 'Generate <strong>5 new single-use Lifetime Premium tokens</strong> in PostgreSQL?',
    confirmLabel: 'Generate',
    btnClass: 'btn-primary',
    iconClass: 'fa-solid fa-key',
  });
  if (!ok) return;
  const res = await api('/api/premium/tokens/generate', { method: 'POST', body: JSON.stringify({ count: 5 }) });
  $('tokenBox').classList.remove('hidden');
  $('tokenBox').innerHTML = '<strong>Generated Tokens:</strong><br>' + res.tokens.map((t) => escapeHtml(t.token)).join('<br>');
  toast('Generated 5 premium tokens!');
});

$('btnBcLoadPreset').addEventListener('click', () => {
  applyPreset($('bcPreset').value);
  toast('Preset loaded into composer.');
});
$('bcTarget').addEventListener('change', (e) => $('bcSingleFields').classList.toggle('hidden', e.target.value !== 'single'));
['bcTitle', 'bcMessage', 'bcColor', 'bcFooter', 'bcImageUrl'].forEach((id) => $(id).addEventListener('input', updatePreview));

$('btnBcSend').addEventListener('click', async () => {
  const targetMode = $('bcTarget').value;
  const dryRun = $('bcDryRun').checked;
  if (!dryRun) {
    const ok = await confirmAction({
      title: 'Confirm Mass Message Broadcast',
      body: `Send this embed for <strong>REAL</strong> to target: <code>${escapeHtml(targetMode)}</code>?`,
      confirmLabel: 'Send Broadcast',
      btnClass: 'btn-danger',
      iconClass: 'fa-solid fa-bullhorn',
    });
    if (!ok) return;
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
        imageUrl: $('bcImageUrl').value.trim() || null,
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
  const name = prompt('New preset name:');
  if (!name) return;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) return toast('Invalid preset name', true);
  try {
    await api('/api/broadcast/presets', {
      method: 'POST',
      body: JSON.stringify({
        slug,
        name: name.trim(),
        title: $('bcTitle').value,
        message: $('bcMessage').value,
        color: $('bcColor').value,
        footer: $('bcFooter').value,
        imageUrl: $('bcImageUrl').value.trim() || null,
      }),
    });
    toast('Preset saved!');
    await loadBroadcast();
    $('bcPreset').value = slug;
  } catch (err) {
    toast(err.message, true);
  }
});

$('btnBcUpdatePreset').addEventListener('click', async () => {
  const slug = $('bcPreset').value;
  const existing = state.presets.find((p) => p.slug === slug);
  if (!existing) return toast('No preset selected', true);
  const name = prompt('Preset name (keep or edit):', existing.name);
  if (name === null) return;
  if (!$('bcTitle').value.trim() || !$('bcMessage').value.trim()) {
    return toast('Load or enter a title and message first', true);
  }
  try {
    await api('/api/broadcast/presets', {
      method: 'POST',
      body: JSON.stringify({
        slug: existing.slug,
        name: name.trim() || existing.name,
        title: $('bcTitle').value,
        message: $('bcMessage').value,
        color: $('bcColor').value,
        footer: $('bcFooter').value,
        imageUrl: $('bcImageUrl').value.trim() || null,
      }),
    });
    toast(`Preset "${name.trim() || existing.name}" updated!`);
    await loadBroadcast();
  } catch (err) {
    toast(err.message, true);
  }
});

$('btnBcDeletePreset').addEventListener('click', async () => {
  const slug = $('bcPreset').value;
  const existing = state.presets.find((p) => p.slug === slug);
  if (!existing) return toast('No preset selected', true);
  const ok = await confirmAction({
    title: 'Delete Preset',
    body: `Permanently delete preset <strong>${escapeHtml(existing.name)}</strong> (<code>${escapeHtml(existing.slug)}</code>)?`,
    confirmLabel: 'Delete Preset',
    danger: true,
  });
  if (!ok) return;
  try {
    await api(`/api/broadcast/presets/${existing.id}`, { method: 'DELETE' });
    toast(`Preset "${existing.name}" deleted.`);
    await loadBroadcast();
  } catch (err) {
    toast(err.message, true);
  }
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
    if (endpoint === '/api/restart') {
      const ok = await confirmAction({
        title: 'Restart Bot',
        body: 'Restart the Firefly bot process now?',
        confirmLabel: 'Restart',
        btnClass: 'btn-danger',
        iconClass: 'fa-solid fa-power-off',
      });
      if (!ok) return;
    }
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
