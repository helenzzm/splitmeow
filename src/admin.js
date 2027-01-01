import {
  getSavedFirebaseConfig,
  FirebaseSparkAdapter,
} from './firebase-spark-adapter.js';

const ADMIN_EMAIL = 'zhaominzzm@gmail.com';
const $ = (sel) => document.querySelector(sel);

let cloudAdapter = null;
let currentUser = null;

function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatNumber(n) {
  const val = Number(n || 0);
  return Number.isFinite(val) ? val.toLocaleString('zh-CN') : '0';
}

function formatUpdatedTime(iso) {
  if (!iso) return '暂无访问记录';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '已更新';
  return `最后更新：${d.toLocaleString('zh-CN', { hour12: false })}`;
}

function isAdminUser(user) {
  return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL);
}

function renderChart(dailyRows) {
  const wrap = $('#visits-chart-wrap');
  if (!dailyRows.length) {
    wrap.innerHTML = '<div class="empty-note">暂无按日访问数据，有登录用户打开 Splitmeow 后会自动累计。</div>';
    return;
  }

  const maxVisits = Math.max(1, ...dailyRows.map((r) => Number(r.visits || 0)));
  const count = dailyRows.length;
  const barWidth = 26;
  const gap = 14;
  const padLeft = 14;
  const padRight = 14;
  const padTop = 26;
  const padBottom = 28;
  const chartHeight = 130;
  const svgWidth = Math.max(320, padLeft + padRight + count * barWidth + Math.max(0, count - 1) * gap);
  const svgHeight = padTop + chartHeight + padBottom;

  const barsSvg = dailyRows
    .map((row, idx) => {
      const visits = Number(row.visits || 0);
      const h = visits > 0 ? Math.max(6, Math.round((visits / maxVisits) * chartHeight)) : 3;
      const x = padLeft + idx * (barWidth + gap);
      const y = padTop + (chartHeight - h);
      const label = String(row.date || '').slice(5);
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="7" fill="${visits > 0 ? '#0f766e' : 'rgba(142,142,147,0.22)'}" />
          <text x="${x + barWidth / 2}" y="${y - 7}" text-anchor="middle" font-size="11" font-weight="600" fill="#1c1c1e">${visits}</text>
          <text x="${x + barWidth / 2}" y="${padTop + chartHeight + 18}" text-anchor="middle" font-size="11" fill="#8e8e93">${escapeHtml(label)}</text>
        </g>
      `;
    })
    .join('');

  wrap.innerHTML = `
    <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" style="min-width:${Math.min(svgWidth, 420)}px;max-height:200px;display:block;" role="img" aria-label="近 14 天访问次数柱状图">
      <line x1="${padLeft}" y1="${padTop + chartHeight}" x2="${svgWidth - padRight}" y2="${padTop + chartHeight}" stroke="rgba(60,60,67,0.12)" stroke-width="1" />
      ${barsSvg}
    </svg>
  `;
}

function renderDailyTable(dailyRows) {
  const wrap = $('#daily-table-wrap');
  if (!dailyRows.length) {
    wrap.innerHTML = '<div class="empty-note">暂无每日记录。</div>';
    return;
  }

  const descRows = [...dailyRows].reverse();
  const rowsHtml = descRows
    .map(
      (row) => `
      <tr>
        <td>${escapeHtml(row.date || '-')}</td>
        <td class="num">${formatNumber(row.visits)}</td>
        <td class="num">${formatNumber(row.newUsers)}</td>
      </tr>
    `
    )
    .join('');

  wrap.innerHTML = `
    <table class="stats-table">
      <thead>
        <tr>
          <th>日期</th>
          <th class="num">访问次数</th>
          <th class="num">新增用户</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
}

async function loadStats() {
  if (!cloudAdapter || !isAdminUser(currentUser)) return;
  const refreshBtn = $('#admin-refresh-btn');
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = '刷新中...';
  }

  try {
    const { summary, daily } = await cloudAdapter.fetchAdminStats(14);
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayRow = daily.find((r) => r.date === todayKey) || { visits: 0, newUsers: 0 };

    $('#kpi-total-users').textContent = formatNumber(summary.totalUsers);
    $('#kpi-total-visits').textContent = formatNumber(summary.totalVisits);
    $('#kpi-today-visits').textContent = formatNumber(todayRow.visits);
    $('#kpi-today-users').textContent = formatNumber(todayRow.newUsers);
    $('#admin-updated-at').textContent = formatUpdatedTime(summary.updatedAt);

    renderChart(daily);
    renderDailyTable(daily);
  } catch (err) {
    showToast(`统计读取失败：${err.message}`);
  } finally {
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = '刷新数据';
    }
  }
}

function updateView(user) {
  const loginGate = $('#admin-login-gate');
  const deniedGate = $('#admin-denied-gate');
  const dashboard = $('#admin-dashboard');
  const authBtn = $('#admin-auth-btn');
  const refreshBtn = $('#admin-refresh-btn');
  const sub = $('#admin-status-sub');

  if (!user) {
    loginGate.classList.remove('hidden');
    deniedGate.classList.add('hidden');
    dashboard.classList.add('hidden');
    refreshBtn.classList.add('hidden');
    authBtn.textContent = 'Google 登录';
    sub.textContent = '请先使用管理员账号登录';
    return;
  }

  authBtn.textContent = '退出登录';

  if (!isAdminUser(user)) {
    loginGate.classList.add('hidden');
    deniedGate.classList.remove('hidden');
    dashboard.classList.add('hidden');
    refreshBtn.classList.add('hidden');
    sub.textContent = '当前账号无权查看';
    $('#denied-email-note').textContent = `当前登录账号 ${user.email || '未知'} 没有查看统计看板的权限。`;
    return;
  }

  loginGate.classList.add('hidden');
  deniedGate.classList.add('hidden');
  dashboard.classList.remove('hidden');
  refreshBtn.classList.remove('hidden');
  sub.textContent = `管理员已验证 · ${user.email}`;
  loadStats();
}

async function handleSignIn(options = {}) {
  if (!cloudAdapter) return showToast('服务尚未就绪，请刷新重试');
  try {
    await cloudAdapter.signInWithGoogle(options);
  } catch (err) {
    showToast(`登录失败：${err.message}`);
  }
}

async function init() {
  if (window.location.hostname === 'helenzzm.github.io' || window.location.hostname === 'splitmeow.web.app') {
    window.location.replace('https://splitmeow.firebaseapp.com/admin.html');
    return;
  }

  const cfg = getSavedFirebaseConfig();
  cloudAdapter = new FirebaseSparkAdapter(cfg);
  try {
    await cloudAdapter.init();
  } catch (err) {
    showToast(`初始化失败：${err.message}`);
    return;
  }

  $('#gate-login-btn').addEventListener('click', () => handleSignIn());
  $('#admin-auth-btn').addEventListener('click', async () => {
    if (currentUser) {
      await cloudAdapter.signOut();
      showToast('已退出登录');
    } else {
      await handleSignIn();
    }
  });
  $('#switch-account-btn').addEventListener('click', async () => {
    await cloudAdapter.signOut();
    await handleSignIn({ selectAccount: true });
  });
  $('#admin-refresh-btn').addEventListener('click', async () => {
    await loadStats();
    showToast('统计数据已刷新');
  });

  cloudAdapter.onAuthChange((user) => {
    currentUser = user;
    updateView(user);
  });
}

init();
