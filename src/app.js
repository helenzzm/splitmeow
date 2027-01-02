import {
  CURRENCIES,
  toCents,
  formatCents,
  computeSplits,
  calculateNetBalances,
  simplifyDebts,
  getUserExpenseDelta,
  settleSingleExpense,
  unsettleSingleExpense,
  recordLedgerSettlement,
  partitionExpensesByStatus,
  computeOverallSummary,
  exportLedgerToCsv,
} from './ledger.js';
import { LocalStorageAdapter } from './storage.js';
import {
  getSavedFirebaseConfig,
  generateInviteCode,
  generateSecureId,
  FirebaseSparkAdapter,
} from './firebase-spark-adapter.js';

const AVATAR_GRADIENTS = [
  'linear-gradient(180deg, #34d399 0%, #0d9488 100%)',
  'linear-gradient(180deg, #60a5fa 0%, #2563eb 100%)',
  'linear-gradient(180deg, #fb923c 0%, #ea580c 100%)',
  'linear-gradient(180deg, #f472b6 0%, #db2777 100%)',
  'linear-gradient(180deg, #a78bfa 0%, #6366f1 100%)',
  'linear-gradient(180deg, #38bdf8 0%, #0284c7 100%)',
  'linear-gradient(180deg, #fbbf24 0%, #d97706 100%)',
];

const CATEGORY_META = {
  food: {
    label: '餐饮',
    tint: '#ea580c',
    bg: 'rgba(234, 88, 12, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v7a3 3 0 0 0 6 0V3M10 3v18M17 3v8a2 2 0 0 0 2 2h0v8"/></svg>',
  },
  transport: {
    label: '交通',
    tint: '#2563eb',
    bg: 'rgba(37, 99, 235, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg>',
  },
  lodging: {
    label: '住宿',
    tint: '#6366f1',
    bg: 'rgba(99, 102, 241, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-5.5h5V20"/></svg>',
  },
  shopping: {
    label: '购物',
    tint: '#db2777',
    bg: 'rgba(219, 39, 119, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  },
  utilities: {
    label: '水电',
    tint: '#d97706',
    bg: 'rgba(217, 119, 6, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>',
  },
  entertainment: {
    label: '娱乐',
    tint: '#0d9488',
    bg: 'rgba(13, 148, 136, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M9 6v12M15 6v12"/></svg>',
  },
  other: {
    label: '其他',
    tint: '#64748b',
    bg: 'rgba(100, 116, 139, 0.1)',
    svg: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/></svg>',
  },
};

const GROUP_THEME_SVGS = {
  trip: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
  home: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-5.5h5V20"/></svg>',
  dining: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v7a3 3 0 0 0 6 0V3M10 3v18M17 3v8a2 2 0 0 0 2 2h0v8"/></svg>',
  activity: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg>',
  other: '<svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.5 14.5a4.8 4.8 0 0 1 4.5 5"/></svg>',
};

const CHEVRON_RIGHT_SVG = '<svg class="chevron-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const CHECK_CIRCLE_SVG = '<svg class="sf-icon-sm" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-1.2 14.2L7 12.4l1.4-1.4 2.4 2.4 4.8-4.8L17 10z"/></svg>';

function hashIndex(str, mod) {
  let h = 0;
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) >>> 0;
  return h % mod;
}

function getMonogram(name) {
  const clean = String(name || '?').trim();
  if (!clean) return '?';
  if (/^[A-Za-z]/.test(clean)) {
    const parts = clean.split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
  }
  return clean.slice(0, 1);
}

function renderAvatarHtml(name, seed, sizeClass = '') {
  const grad = AVATAR_GRADIENTS[hashIndex(seed || name, AVATAR_GRADIENTS.length)];
  return `<span class="ios-avatar ${sizeClass}" style="background:${grad}">${esc(getMonogram(name))}</span>`;
}

function resolveGroupThemeKey(ledger) {
  const icon = String(ledger.icon || '').trim();
  if (icon in GROUP_THEME_SVGS) return icon;
  if (icon === '🚗' || icon === '✈️' || /游|行|车|飞/.test(ledger.name)) return 'trip';
  if (icon === '🏠' || /合租|家|公寓|房/.test(ledger.name)) return 'home';
  if (icon === '🍽️' || /餐|饭|吃|酒/.test(ledger.name)) return 'dining';
  return 'other';
}

function getLedgerDisplayName(ledger, currentUid) {
  if (ledger.type === 'direct') {
    const other = (ledger.members || []).find((m) => m.id !== currentUid);
    if (other?.name) return other.name;
  }
  return ledger.name;
}

function renderLedgerAvatarHtml(ledger, currentUid) {
  if (ledger.type === 'direct') {
    const displayName = getLedgerDisplayName(ledger, currentUid);
    const other = (ledger.members || []).find((m) => m.id !== currentUid);
    return renderAvatarHtml(displayName, other?.id || ledger.id);
  }
  const themeKey = resolveGroupThemeKey(ledger);
  const grad = AVATAR_GRADIENTS[hashIndex(ledger.id || ledger.name, AVATAR_GRADIENTS.length)];
  return `<span class="ios-group-icon" style="background:${grad}">${GROUP_THEME_SVGS[themeKey]}</span>`;
}

const localStore = new LocalStorageAdapter();
const CLOUD_CACHE_KEY = 'splitmeow_cloud_cache_v1';

let cloudAdapter = null;
let cloudUser = null;
let cachedSessionUser = null;
let authResolved = false;
let state = { activeUserId: 'u_me', ledgers: [] };

// Real-time social streams when authenticated
let friendships = [];
let incomingRequests = [];
let outgoingRequests = [];
let sentFriendInvites = [];
let groupInvites = [];

let activePage = 'friends';
let selectedLedgerId = null;
let activeTab = 'expenses';
let statusFilter = 'all';
let searchQuery = '';
let editingExpenseId = null;
let pendingTransfer = null;

function readCloudCache() {
  try {
    const raw = localStorage.getItem(CLOUD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCloudCache() {
  if (!cloudUser?.uid) return;
  try {
    localStorage.setItem(
      CLOUD_CACHE_KEY,
      JSON.stringify({
        uid: cloudUser.uid,
        displayName: cloudUser.displayName || '',
        email: cloudUser.email || '',
        ledgers: Array.isArray(state?.ledgers) ? state.ledgers : [],
        friendships: Array.isArray(friendships) ? friendships : [],
        savedAt: Date.now(),
      })
    );
  } catch {}
}

function clearCloudCache() {
  try {
    localStorage.removeItem(CLOUD_CACHE_KEY);
  } catch {}
}

const urlParams = new URLSearchParams(window.location.search);
let pendingGroupJoinCode = urlParams.get('join') || '';
let pendingFriendInviteCode = urlParams.get('friend') || '';

const $ = (sel) => document.querySelector(sel);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function getSelectedLedger() {
  if (!selectedLedgerId) return null;
  return state.ledgers.find((l) => l.id === selectedLedgerId) || null;
}

function getCurrentUserIdForLedger(ledger) {
  const effectiveUid = cloudUser?.uid || cachedSessionUser?.uid;
  if (!ledger) return effectiveUid || state.activeUserId || 'u_me';
  if (effectiveUid && ledger.members.some((m) => m.id === effectiveUid)) return effectiveUid;
  if (ledger.members.some((m) => m.id === state.activeUserId)) return state.activeUserId;
  return ledger.members[0]?.id || 'u_me';
}

function baseAppUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

async function persistLedger(ledger) {
  if (cloudAdapter && cloudUser && ledger) {
    try {
      await cloudAdapter.saveLedger(ledger, cloudUser.uid);
      writeCloudCache();
    } catch (err) {
      showToast(`云端同步失败：${err.message}`);
    }
  } else {
    await localStore.saveState(state);
  }
  render();
}

function openLedgerDetail(ledgerId) {
  const target = state.ledgers.find((l) => l.id === ledgerId);
  if (!target) return;
  selectedLedgerId = ledgerId;
  activePage = target.type === 'direct' ? 'friends' : 'groups';
  activeTab = 'expenses';
  statusFilter = 'all';
  searchQuery = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  render();
}

function closeLedgerDetail() {
  selectedLedgerId = null;
  render();
}

function switchPage(page) {
  activePage = page;
  selectedLedgerId = null;
  render();
}

function renderAuthControls() {
  const badge = $('#cloud-status-badge');
  const authBtn = $('#google-auth-btn');
  const joinBtn = $('#join-code-btn');
  const banner = $('#pending-invite-banner');

  const activeAccount = cloudUser || cachedSessionUser;
  const hasPendingLink = Boolean(pendingGroupJoinCode || pendingFriendInviteCode);
  banner.classList.toggle('hidden', Boolean(activeAccount) || !authResolved || !hasPendingLink);

  if (cloudUser) {
    const label = cloudUser.displayName || cloudUser.email || '已登录';
    badge.textContent = `已登录 · ${label}`;
    authBtn.textContent = '退出';
    authBtn.className = 'btn btn-secondary btn-sm';
    joinBtn.style.display = 'inline-flex';
  } else if (cachedSessionUser) {
    const label = cachedSessionUser.displayName || cachedSessionUser.email || '已登录';
    badge.textContent = `同步中 · ${label}`;
    authBtn.textContent = '退出';
    authBtn.className = 'btn btn-secondary btn-sm';
    joinBtn.style.display = 'inline-flex';
  } else if (!authResolved) {
    badge.textContent = '正在连接云端...';
    authBtn.textContent = 'Google 登录';
    authBtn.className = 'btn btn-secondary btn-sm';
    joinBtn.style.display = 'none';
  } else {
    badge.textContent = '本地演示模式';
    authBtn.textContent = 'Google 登录';
    authBtn.className = 'btn btn-primary btn-sm';
    joinBtn.style.display = 'none';
  }
}

function renderFriendRequestsUI() {
  const inBox = $('#incoming-requests-box');
  const outBox = $('#outgoing-requests-box');

  if (!cloudUser || incomingRequests.length === 0) {
    inBox.classList.add('hidden');
    inBox.innerHTML = '';
  } else {
    inBox.classList.remove('hidden');
    inBox.innerHTML = `
      <div class="group-section-title" style="margin:0;color:var(--primary)">新的好友申请 · ${incomingRequests.length}</div>
      ${incomingRequests
        .map(
          (req) => `
          <div class="request-row">
            <div style="display:flex;align-items:center;gap:10px;min-width:0">
              ${renderAvatarHtml(req.fromName, req.fromUid, 'ios-avatar-sm')}
              <div style="min-width:0">
                <div style="font-weight:600;font-size:14px">${esc(req.fromName)}</div>
                <div class="text-muted" style="font-size:12px">${esc(req.fromEmail)}</div>
              </div>
            </div>
            <div class="request-actions">
              <button class="btn btn-primary btn-sm btn-pill" data-accept-req="${esc(req.id)}">同意</button>
              <button class="btn btn-secondary btn-sm btn-pill" data-decline-req="${esc(req.id)}">拒绝</button>
            </div>
          </div>
        `
        )
        .join('')}
    `;

    inBox.querySelectorAll('[data-accept-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const req = incomingRequests.find((r) => r.id === btn.dataset.acceptReq);
        if (!req) return;
        btn.disabled = true;
        try {
          const ledgerId = await cloudAdapter.acceptFriendRequest(req, cloudUser);
          showToast(`已和 ${req.fromName} 成为好友`);
          selectedLedgerId = ledgerId;
        } catch (err) {
          showToast(`同意失败：${err.message}`);
          btn.disabled = false;
        }
      });
    });

    inBox.querySelectorAll('[data-decline-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await cloudAdapter.declineFriendRequest(btn.dataset.declineReq);
          showToast('已拒绝好友申请');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  const hasOutgoing = cloudUser && (outgoingRequests.length > 0 || sentFriendInvites.length > 0);
  if (!hasOutgoing) {
    outBox.classList.add('hidden');
    outBox.innerHTML = '';
  } else {
    outBox.classList.remove('hidden');
    const outReqHtml = outgoingRequests
      .map(
        (req) => `
        <div class="request-row">
          <div>
            <div style="font-weight:600;font-size:13px">等待 ${esc(req.toName)} 同意好友申请</div>
            <div class="text-muted" style="font-size:12px">${esc(req.createdAt.slice(0, 10))}</div>
          </div>
          <button class="btn btn-secondary btn-sm" data-cancel-req="${esc(req.id)}">撤回</button>
        </div>
      `
      )
      .join('');

    const invHtml = sentFriendInvites
      .map(
        (inv) => `
        <div class="request-row">
          <div>
            <div style="font-weight:600;font-size:13px">${inv.reusable ? '个人好友邀请链接' : '待领取好友邀请'} · ${esc(inv.code)}</div>
            <div class="text-muted" style="font-size:12px">${inv.reusable ? '可发给多位朋友重复使用，随时可撤销' : '发给未注册朋友，登录后自动绑定'}</div>
          </div>
          <div class="request-actions">
            <button class="btn btn-secondary btn-sm" data-copy-finv="${esc(inv.code)}">复制链接</button>
            <button class="btn btn-danger btn-sm" data-revoke-finv="${esc(inv.code)}">撤销</button>
          </div>
        </div>
      `
      )
      .join('');

    outBox.innerHTML = `
      <div class="group-section-title" style="margin:0">我的好友邀请</div>
      ${outReqHtml}
      ${invHtml}
    `;

    outBox.querySelectorAll('[data-cancel-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await cloudAdapter.cancelFriendRequest(btn.dataset.cancelReq);
        showToast('已撤回申请');
      });
    });

    outBox.querySelectorAll('[data-copy-finv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.copyFinv;
        const url = `${baseAppUrl()}?friend=${encodeURIComponent(code)}`;
        navigator.clipboard?.writeText(`来 Splitmeow 加我好友一起记账：${url}`).then(
          () => showToast('已复制好友邀请链接'),
          () => showToast(`邀请码：${code}`)
        );
      });
    });

    outBox.querySelectorAll('[data-revoke-finv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await cloudAdapter.revokeFriendInvite(btn.dataset.revokeFinv);
        showToast('已撤销邀请链接');
      });
    });
  }
}

function renderGroupInvitesUI() {
  const box = $('#group-invites-box');
  if (!cloudUser || groupInvites.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="group-section-title" style="margin:0;color:var(--primary)">群组邀请 · ${groupInvites.length}</div>
    ${groupInvites
      .map(
        (inv) => `
        <div class="request-row">
          <div>
            <div style="font-weight:600;font-size:14px">${esc(inv.ledgerName)}</div>
            <div class="text-muted" style="font-size:12px">${esc(inv.fromName)} 邀请你加入</div>
          </div>
          <div class="request-actions">
            <button class="btn btn-primary btn-sm btn-pill" data-accept-ginv="${esc(inv.id)}">加入群组</button>
            <button class="btn btn-secondary btn-sm btn-pill" data-decline-ginv="${esc(inv.id)}">忽略</button>
          </div>
        </div>
      `
      )
      .join('')}
  `;

  box.querySelectorAll('[data-accept-ginv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const inv = groupInvites.find((g) => g.id === btn.dataset.acceptGinv);
      if (!inv) return;
      btn.disabled = true;
      try {
        const ledgerId = await cloudAdapter.acceptGroupInvite(inv, cloudUser);
        showToast(`已加入「${inv.ledgerName}」`);
        selectedLedgerId = ledgerId;
      } catch (err) {
        showToast(`加入失败：${err.message}`);
        btn.disabled = false;
      }
    });
  });

  box.querySelectorAll('[data-decline-ginv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await cloudAdapter.declineGroupInvite(btn.dataset.declineGinv);
      showToast('已忽略群组邀请');
    });
  });
}

function renderLedgerRowCard(ledger) {
  const uid = getCurrentUserIdForLedger(ledger);
  const displayName = getLedgerDisplayName(ledger, uid);
  const balances = calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements);
  const bal = balances[uid] || 0;
  const { unsettled, settled } = partitionExpensesByStatus(ledger.expenses);

  const metaParts = [];
  if (ledger.type === 'group') metaParts.push(`${ledger.members.length} 人`);
  if (unsettled.length > 0) metaParts.push(`${unsettled.length} 笔未结清`);
  if (settled.length > 0) metaParts.push(`${settled.length} 笔已结清`);
  if (unsettled.length === 0 && settled.length === 0) metaParts.push('暂无账单');

  let balHtml = '';
  if (bal > 0) {
    balHtml = `
      <div class="ledger-row-balance">
        <div class="ledger-row-bal-label">应收</div>
        <div class="ledger-row-bal-amt text-pos">${formatCents(bal, ledger.currency)}</div>
      </div>
    `;
  } else if (bal < 0) {
    balHtml = `
      <div class="ledger-row-balance">
        <div class="ledger-row-bal-label">应付</div>
        <div class="ledger-row-bal-amt text-neg">${formatCents(-bal, ledger.currency)}</div>
      </div>
    `;
  } else {
    balHtml = `
      <div class="ledger-row-balance">
        <span class="badge badge-settled">${CHECK_CIRCLE_SVG}已结清</span>
      </div>
    `;
  }

  return `
    <button class="ledger-row-card" data-open-ledger="${esc(ledger.id)}">
      <div class="ledger-row-left">
        ${renderLedgerAvatarHtml(ledger, uid)}
        <div class="ledger-row-info">
          <div class="ledger-row-name">${esc(displayName)}</div>
          <div class="ledger-row-meta">${esc(metaParts.join(' · '))}</div>
        </div>
      </div>
      <div class="ledger-row-right">
        ${balHtml}
        ${CHEVRON_RIGHT_SVG}
      </div>
    </button>
  `;
}

function renderListPages() {
  const uid = cloudUser ? cloudUser.uid : state.activeUserId;
  const directs = state.ledgers.filter((l) => l.type === 'direct');
  const groups = state.ledgers.filter((l) => l.type === 'group');

  $('#nav-friends-count').textContent = directs.length;
  $('#nav-groups-count').textContent = groups.length;
  $('#nav-friends-dot').classList.toggle('hidden', incomingRequests.length === 0);
  $('#nav-groups-dot').classList.toggle('hidden', groupInvites.length === 0);

  renderFriendRequestsUI();
  renderGroupInvitesUI();

  const fSummary = computeOverallSummary(directs, uid)[0] || {
    currency: 'USD', owedToYouCents: 0, youOweCents: 0, netCents: 0,
  };
  $('#friends-owed').textContent = formatCents(fSummary.owedToYouCents, fSummary.currency);
  $('#friends-owe').textContent = formatCents(fSummary.youOweCents, fSummary.currency);
  const fNetEl = $('#friends-net');
  fNetEl.textContent = formatCents(fSummary.netCents, fSummary.currency, { showSign: true });
  fNetEl.className = `stat-value ${fSummary.netCents > 0 ? 'text-pos' : fSummary.netCents < 0 ? 'text-neg' : ''}`;

  const gSummary = computeOverallSummary(groups, uid)[0] || {
    currency: 'USD', owedToYouCents: 0, youOweCents: 0, netCents: 0,
  };
  $('#groups-owed').textContent = formatCents(gSummary.owedToYouCents, gSummary.currency);
  $('#groups-owe').textContent = formatCents(gSummary.youOweCents, gSummary.currency);
  const gNetEl = $('#groups-net');
  gNetEl.textContent = formatCents(gSummary.netCents, gSummary.currency, { showSign: true });
  gNetEl.className = `stat-value ${gSummary.netCents > 0 ? 'text-pos' : gSummary.netCents < 0 ? 'text-neg' : ''}`;

  const isInitialLoading = !authResolved && !cachedSessionUser && state.ledgers.length === 0;

  $('#direct-list').innerHTML =
    directs.length > 0
      ? directs.map(renderLedgerRowCard).join('')
      : isInitialLoading
      ? `
        <div class="empty-state-card">
          <div class="empty-icon-ring">
            <svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>
          </div>
          <div style="font-weight:700">正在同步你的好友账本</div>
          <p class="text-muted" style="margin:0;font-size:13px">正在连接云端，请稍候...</p>
        </div>
      `
      : `
        <div class="empty-state-card">
          <div class="empty-icon-ring">
            <svg class="sf-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>
          </div>
          <div style="font-weight:700">还没有已添加的好友</div>
          <p class="text-muted" style="margin:0;font-size:13px">轻点上方「添加好友」，输入朋友的 Google 邮箱即可发送好友申请或生成邀请链接。</p>
        </div>
      `;

  $('#group-list').innerHTML =
    groups.length > 0
      ? groups.map(renderLedgerRowCard).join('')
      : isInitialLoading
      ? `
        <div class="empty-state-card">
          <div class="empty-icon-ring">${GROUP_THEME_SVGS.other}</div>
          <div style="font-weight:700">正在同步你的群组账本</div>
          <p class="text-muted" style="margin:0;font-size:13px">正在连接云端，请稍候...</p>
        </div>
      `
      : `
        <div class="empty-state-card">
          <div class="empty-icon-ring">${GROUP_THEME_SVGS.other}</div>
          <div style="font-weight:700">还没有记账群组</div>
          <p class="text-muted" style="margin:0;font-size:13px">轻点上方「新建群组」，从已添加的好友里勾选成员一起记账。</p>
        </div>
      `;

  document.querySelectorAll('[data-open-ledger]').forEach((btn) => {
    btn.addEventListener('click', () => openLedgerDetail(btn.dataset.openLedger));
  });
}

function renderHero(ledger, balances, transfers) {
  const uid = getCurrentUserIdForLedger(ledger);
  const displayName = getLedgerDisplayName(ledger, uid);
  const { unsettled, settled } = partitionExpensesByStatus(ledger.expenses);
  const myBal = balances[uid] || 0;

  $('#back-to-list-label').textContent = ledger.type === 'direct' ? '好友' : '群组';
  $('#hero-avatar').innerHTML = renderLedgerAvatarHtml(ledger, uid);
  $('#hero-group-title').textContent = displayName;
  $('#hero-subtitle').textContent =
    ledger.type === 'direct'
      ? `1 对 1 专属账本 · ${ledger.currency}`
      : `多人小组 · ${ledger.members.length} 人 · ${ledger.currency}`;

  // Invite link button applies to group ledgers
  $('#copy-invite-btn').style.display = ledger.type === 'group' ? 'inline-flex' : 'none';

  $('#stat-unsettled-count').textContent = `${unsettled.length} 笔`;
  $('#stat-settled-count').textContent = `${settled.length} 笔`;

  const myEl = $('#stat-my-balance');
  myEl.textContent = formatCents(myBal, ledger.currency, { showSign: true });
  myEl.className = `stat-value ${myBal > 0 ? 'text-pos' : myBal < 0 ? 'text-neg' : 'text-pos'}`;
  $('#stat-my-label').textContent =
    myBal > 0 ? '当前应收' : myBal < 0 ? '当前应付' : '已全部结清';

  const settleAllBtn = $('#quick-settle-all-btn');
  if (transfers.length > 0) {
    settleAllBtn.style.display = 'inline-flex';
    settleAllBtn.onclick = () => openSettleModal(transfers[0]);
  } else {
    settleAllBtn.style.display = 'none';
  }

  // Only show perspective switcher in local demo mode
  const pWrap = $('#perspective-bar-wrap');
  if (cloudUser || cachedSessionUser) {
    pWrap.classList.add('hidden');
  } else {
    pWrap.classList.remove('hidden');
    $('#perspective-pills').innerHTML = ledger.members
      .map(
        (m) => `
        <button class="pill-btn ${m.id === uid ? 'active' : ''}" data-user-id="${esc(m.id)}">
          ${esc(m.name)}
        </button>`
      )
      .join('');

    $('#perspective-pills').querySelectorAll('[data-user-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeUserId = btn.dataset.userId;
        localStore.saveState(state);
        render();
      });
    });
  }

  const membersStrip = $('#group-members-strip');
  if (cloudUser && ledger.type === 'group') {
    membersStrip.classList.remove('hidden');
    renderGroupMemberChips(membersStrip, ledger);
  } else {
    membersStrip.classList.add('hidden');
    membersStrip.innerHTML = '';
  }
}

function getFriendRelationWith(memberUid) {
  if (!cloudUser) return { status: 'self' };
  if (memberUid === cloudUser.uid) return { status: 'self' };
  if (friendships.some((fs) => (fs.uids || []).includes(memberUid))) {
    return { status: 'friend' };
  }
  const incoming = incomingRequests.find((r) => r.fromUid === memberUid);
  if (incoming) return { status: 'incoming', request: incoming };
  if (outgoingRequests.some((r) => r.toUid === memberUid)) {
    return { status: 'outgoing' };
  }
  return { status: 'none' };
}

function renderGroupMemberChips(container, ledger, { showHeader = true } = {}) {
  if (!container || !ledger || !cloudUser) return;
  const members = ledger.members || [];
  const hasAddable = members.some((m) => {
    const rel = getFriendRelationWith(m.id);
    return rel.status === 'none' || rel.status === 'incoming';
  });

  const chipsHtml = members
    .map((m) => {
      const rel = getFriendRelationWith(m.id);
      let badgeHtml = '';
      if (rel.status === 'self') {
        badgeHtml = '<span class="member-chip-tag">我</span>';
      } else if (rel.status === 'friend') {
        badgeHtml = '<span class="member-chip-tag">已是好友</span>';
      } else if (rel.status === 'outgoing') {
        badgeHtml = '<span class="member-chip-tag">待同意</span>';
      } else if (rel.status === 'incoming') {
        badgeHtml = `<button type="button" class="member-chip-action is-accept" data-gm-accept-req="${esc(rel.request.id)}">同意好友</button>`;
      } else {
        badgeHtml = `<button type="button" class="member-chip-action" data-gm-add-uid="${esc(m.id)}" data-gm-add-name="${esc(m.name)}">+ 加好友</button>`;
      }
      return `
        <span class="member-chip">
          ${renderAvatarHtml(m.name, m.id, 'ios-avatar-xs')}
          <span class="member-chip-name">${esc(m.name)}</span>
          ${badgeHtml}
        </span>
      `;
    })
    .join('');

  container.innerHTML = `
    ${
      showHeader
        ? `<div class="group-members-head">
            <span>群成员 · ${members.length} 人</span>
            <span>${hasAddable ? '点击按钮一键互加好友' : '全员已互为好友'}</span>
          </div>`
        : ''
    }
    <div class="group-members-chips">${chipsHtml}</div>
  `;

  container.querySelectorAll('[data-gm-add-uid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!cloudAdapter || !cloudUser) return;
      const targetUid = btn.dataset.gmAddUid;
      const targetName = btn.dataset.gmAddName || '群成员';
      btn.disabled = true;
      btn.textContent = '发送中';
      try {
        await cloudAdapter.sendFriendRequest(
          cloudUser,
          { uid: targetUid, displayName: targetName },
          ledger.currency || 'USD'
        );
        showToast(`已向 ${targetName} 发送好友申请`);
        btn.outerHTML = '<span class="member-chip-tag">待同意</span>';
      } catch (err) {
        showToast(err.message);
        btn.disabled = false;
        btn.textContent = '+ 加好友';
      }
    });
  });

  container.querySelectorAll('[data-gm-accept-req]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!cloudAdapter || !cloudUser) return;
      const req = incomingRequests.find((r) => r.id === btn.dataset.gmAcceptReq);
      if (!req) return;
      btn.disabled = true;
      btn.textContent = '处理中';
      try {
        await cloudAdapter.acceptFriendRequest(req, cloudUser);
        showToast(`已和 ${req.fromName} 成为好友`);
      } catch (err) {
        showToast(`同意失败：${err.message}`);
        btn.disabled = false;
        btn.textContent = '同意好友';
      }
    });
  });
}

const SPLIT_MODE_LABELS = {
  equal: '平均分',
  shares: '按整数份数',
  exact: '按具体金额',
  percent: '按百分比',
  full: '单人承担全额',
};

function renderExpenseCard(ledger, exp, memberMap, uid) {
  const cat = CATEGORY_META[exp.category] || CATEGORY_META.other;
  const delta = getUserExpenseDelta(exp, uid);
  const isSettled = Boolean(exp.settledAt);
  const shortDate = String(exp.date || '').slice(5, 10);
  const amtText =
    isSettled
      ? formatCents(exp.amountCents, ledger.currency)
      : delta > 0
      ? formatCents(delta, ledger.currency, { showSign: true })
      : delta < 0
      ? formatCents(delta, ledger.currency)
      : formatCents(exp.amountCents, ledger.currency);
  const amtClass = isSettled ? 'text-muted' : delta > 0 ? 'text-pos' : delta < 0 ? 'text-neg' : 'text-muted';

  return `
    <button type="button" class="expense-line-row ${isSettled ? 'is-settled' : ''}" data-open-exp-detail="${esc(exp.id)}">
      <span class="exp-mini-icon" style="color:${cat.tint};background:${cat.bg}">${cat.svg}</span>
      <span class="exp-line-date">${esc(shortDate)}</span>
      <span class="exp-line-title">${esc(exp.title)}</span>
      <span class="exp-line-amt ${amtClass}">${amtText}</span>
      ${CHEVRON_RIGHT_SVG}
    </button>
  `;
}

function openExpenseDetailModal(ledger, expId) {
  if (!ledger) return;
  const exp = ledger.expenses.find((e) => e.id === expId && !e.deletedAt);
  if (!exp) return;

  const uid = getCurrentUserIdForLedger(ledger);
  const memberMap = Object.fromEntries(ledger.members.map((m) => [m.id, m]));
  const cat = CATEGORY_META[exp.category] || CATEGORY_META.other;
  const payer = memberMap[exp.paidBy]?.name || '未知';
  const delta = getUserExpenseDelta(exp, uid);
  const isSettled = Boolean(exp.settledAt);
  const deltaText =
    delta > 0
      ? `应收 ${formatCents(delta, ledger.currency)}`
      : delta < 0
      ? `应付 ${formatCents(-delta, ledger.currency)}`
      : '未参与分摊';
  const deltaClass = isSettled ? 'text-muted' : delta > 0 ? 'text-pos' : delta < 0 ? 'text-neg' : 'text-muted';
  const statusBadge = isSettled
    ? `<span class="badge badge-settled">${CHECK_CIRCLE_SVG}已结清 · ${esc(exp.settledAt.slice(5, 10))}</span>`
    : '<span class="badge badge-unsettled">未结清</span>';
  const splitModeLabel = SPLIT_MODE_LABELS[exp.splitMode] || '平均分';

  const splitRowsHtml = Object.entries(exp.splits || {})
    .map(([memberId, cents]) => {
      const mName = memberMap[memberId]?.name || '成员';
      let extraBasis = '';
      if (exp.splitMode === 'shares' && exp.shares?.[memberId] !== undefined) {
        extraBasis = `${exp.shares[memberId]} 份 · `;
      } else if (exp.splitMode === 'percent' && exp.percents?.[memberId] !== undefined) {
        extraBasis = `${exp.percents[memberId]}% · `;
      }
      return `
        <div class="exp-detail-split-row">
          <span style="display:flex;align-items:center;gap:8px;min-width:0">
            ${renderAvatarHtml(mName, memberId, 'ios-avatar-xs')}
            <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(mName)}</span>
          </span>
          <span style="font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap">
            <span class="text-muted" style="font-weight:500">${esc(extraBasis)}</span>${formatCents(cents, ledger.currency)}
          </span>
        </div>
      `;
    })
    .join('');

  $('#exp-detail-icon').innerHTML = `<span class="exp-mini-icon" style="color:${cat.tint};background:${cat.bg}">${cat.svg}</span>`;
  $('#exp-detail-title').textContent = exp.title;
  $('#exp-detail-body').innerHTML = `
    <div class="exp-detail-hero">
      <div>
        <div class="text-muted" style="font-size:12px">账单总额</div>
        <div class="exp-detail-amount">${formatCents(exp.amountCents, ledger.currency)}</div>
      </div>
      <div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        ${statusBadge}
        <span class="${deltaClass}" style="font-size:13px;font-weight:600">${deltaText}</span>
      </div>
    </div>

    <div class="exp-detail-meta">
      <div class="exp-detail-meta-row">
        <span class="exp-detail-meta-label">付款人</span>
        <span class="exp-detail-meta-val">${esc(payer)}</span>
      </div>
      <div class="exp-detail-meta-row">
        <span class="exp-detail-meta-label">消费日期</span>
        <span class="exp-detail-meta-val">${esc(exp.date)}</span>
      </div>
      <div class="exp-detail-meta-row">
        <span class="exp-detail-meta-label">分类</span>
        <span class="exp-detail-meta-val">${esc(cat.label)}</span>
      </div>
      <div class="exp-detail-meta-row">
        <span class="exp-detail-meta-label">分摊方式</span>
        <span class="exp-detail-meta-val">${esc(splitModeLabel)} · ${Object.keys(exp.splits || {}).length} 人</span>
      </div>
      ${
        exp.notes
          ? `<div class="exp-detail-meta-row">
              <span class="exp-detail-meta-label">备注</span>
              <span class="exp-detail-meta-val">${esc(exp.notes)}</span>
            </div>`
          : ''
      }
    </div>

    <div class="group-section-title" style="margin:14px 0 6px">每人分摊明细</div>
    <div class="exp-detail-splits">${splitRowsHtml}</div>

    <div class="exp-detail-actions">
      ${
        isSettled
          ? `<button type="button" class="btn btn-secondary" style="flex:1" id="detail-unsettle-exp-btn">撤回结清</button>`
          : `<button type="button" class="btn btn-primary" style="flex:1" id="detail-settle-exp-btn">标记已结清</button>`
      }
      <button type="button" class="btn btn-secondary" id="detail-edit-exp-btn">编辑</button>
      <button type="button" class="btn btn-danger" id="detail-del-exp-btn">删除</button>
    </div>
  `;

  $('#detail-settle-exp-btn')?.addEventListener('click', () => {
    settleSingleExpense(ledger, exp.id);
    ledger.activity.unshift({
      id: `act_${Date.now()}`,
      summary: `已结清单笔账单「${exp.title || ''}」`,
      timestamp: new Date().toISOString().slice(0, 10),
    });
    $('#expense-detail-modal').classList.add('hidden');
    showToast('已标记为已结清');
    persistLedger(ledger);
  });

  $('#detail-unsettle-exp-btn')?.addEventListener('click', () => {
    unsettleSingleExpense(ledger, exp.id);
    ledger.activity.unshift({
      id: `act_${Date.now()}`,
      summary: `撤回了「${exp.title || ''}」的结清状态`,
      timestamp: new Date().toISOString().slice(0, 10),
    });
    $('#expense-detail-modal').classList.add('hidden');
    showToast('已恢复为未结清');
    persistLedger(ledger);
  });

  $('#detail-edit-exp-btn')?.addEventListener('click', () => {
    $('#expense-detail-modal').classList.add('hidden');
    openExpenseModal(exp.id);
  });

  $('#detail-del-exp-btn')?.addEventListener('click', () => {
    $('#expense-detail-modal').classList.add('hidden');
    softDeleteExpense(exp.id);
  });

  $('#expense-detail-modal').classList.remove('hidden');
}

function renderExpensesTab(ledger) {
  const uid = getCurrentUserIdForLedger(ledger);
  const memberMap = Object.fromEntries(ledger.members.map((m) => [m.id, m]));
  const { unsettled, settled } = partitionExpensesByStatus(ledger.expenses);

  const matchSearch = (e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      e.title.toLowerCase().includes(q) ||
      (e.notes || '').toLowerCase().includes(q) ||
      (memberMap[e.paidBy]?.name || '').toLowerCase().includes(q)
    );
  };

  const filteredUnsettled = unsettled.filter(matchSearch);
  const filteredSettled = settled.filter(matchSearch);

  let bodyHtml = '';
  if (statusFilter === 'all' || statusFilter === 'unsettled') {
    bodyHtml += `
      <div class="group-section-title">未结清账单 · ${filteredUnsettled.length}</div>
      ${
        filteredUnsettled.length === 0
          ? `<p class="text-muted" style="padding:12px 0;font-size:13px">当前没有未结清账单。</p>`
          : `<div class="expense-list-group">${filteredUnsettled.map((e) => renderExpenseCard(ledger, e, memberMap, uid)).join('')}</div>`
      }
    `;
  }
  if (statusFilter === 'all' || statusFilter === 'settled') {
    bodyHtml += `
      <div class="group-section-title" style="margin-top:16px">已结清账单 · ${filteredSettled.length}</div>
      ${
        filteredSettled.length === 0
          ? `<p class="text-muted" style="padding:12px 0;font-size:13px">暂无已结清记录。</p>`
          : `<div class="expense-list-group">${filteredSettled.map((e) => renderExpenseCard(ledger, e, memberMap, uid)).join('')}</div>`
      }
    `;
  }

  $('#tab-content').innerHTML = `
    <div class="toolbar">
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="pill-btn ${statusFilter === 'all' ? 'active' : ''}" data-status-filter="all">全部 ${unsettled.length + settled.length}</button>
        <button class="pill-btn ${statusFilter === 'unsettled' ? 'active' : ''}" data-status-filter="unsettled">未结清 ${unsettled.length}</button>
        <button class="pill-btn ${statusFilter === 'settled' ? 'active' : ''}" data-status-filter="settled">已结清 ${settled.length}</button>
      </div>
      <input id="exp-search" class="input" style="flex:1;min-width:160px" placeholder="搜索项目或备注..." value="${esc(searchQuery)}" />
    </div>
    ${bodyHtml}
  `;

  $('#tab-content').querySelectorAll('[data-status-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.statusFilter;
      renderExpensesTab(ledger);
    });
  });

  $('#exp-search').addEventListener('input', (ev) => {
    searchQuery = ev.target.value;
    renderExpensesTab(ledger);
    const input = $('#exp-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  $('#tab-content').querySelectorAll('[data-open-exp-detail]').forEach((row) => {
    row.addEventListener('click', () => {
      openExpenseDetailModal(ledger, row.dataset.openExpDetail);
    });
  });
}

function renderBalancesTab(ledger, balances, transfers) {
  const memberMap = Object.fromEntries(ledger.members.map((m) => [m.id, m]));
  const activeSettlements = ledger.settlements.filter((s) => !s.deletedAt);

  const transfersHtml =
    transfers.length === 0
      ? `<div class="transfer-card"><span class="text-pos" style="display:inline-flex;align-items:center;gap:6px;font-weight:600">${CHECK_CIRCLE_SVG}当前所有账目已全部结清，无需转账</span></div>`
      : transfers
          .map(
            (t, idx) => `
              <div class="transfer-card">
                <div>
                  <strong>${esc(memberMap[t.from]?.name || t.from)}</strong> → <strong>${esc(memberMap[t.to]?.name || t.to)}</strong>
                  <div class="text-muted" style="font-size:12px">待结清建议转账</div>
                </div>
                <div style="display:flex;align-items:center;gap:10px">
                  <strong style="font-size:16px;font-variant-numeric:tabular-nums">${formatCents(t.amountCents, ledger.currency)}</strong>
                  <button class="btn btn-primary btn-sm btn-pill" data-settle-idx="${idx}">一键结清</button>
                </div>
              </div>
            `
          )
          .join('');

  const membersHtml = ledger.members
    .map((m) => {
      const bal = balances[m.id] || 0;
      return `
        <div class="balance-row">
          <div style="display:flex;align-items:center;gap:10px">
            ${renderAvatarHtml(m.name, m.id || m.name, 'ios-avatar-sm')}
            <span style="font-weight:500">${esc(m.name)}</span>
          </div>
          <strong class="${bal > 0 ? 'text-pos' : bal < 0 ? 'text-neg' : 'text-muted'}" style="font-variant-numeric:tabular-nums">
            ${bal > 0 ? `应收 ${formatCents(bal, ledger.currency)}` : bal < 0 ? `应付 ${formatCents(-bal, ledger.currency)}` : '已结清'}
          </strong>
        </div>
      `;
    })
    .join('');

  const settlementsHtml =
    activeSettlements.length === 0
      ? `<p class="text-muted" style="font-size:13px">暂无历史结清转账记录。</p>`
      : activeSettlements
          .slice()
          .reverse()
          .map(
            (s) => `
            <div class="balance-row">
              <div>
                <div style="font-size:13px">
                  <strong>${esc(memberMap[s.fromMemberId]?.name || s.fromMemberId)}</strong> 已还给 <strong>${esc(memberMap[s.toMemberId]?.name || s.toMemberId)}</strong>
                </div>
                <div class="text-muted" style="font-size:12px">${esc(s.note || '结清转账')} · ${esc((s.createdAt || '').slice(0, 10))}</div>
              </div>
              <strong class="text-pos" style="font-variant-numeric:tabular-nums">${formatCents(s.amountCents, ledger.currency)}</strong>
            </div>
          `
          )
          .join('');

  $('#tab-content').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0;font-size:15px">${ledger.type === 'direct' ? '1 对 1 结清方案' : '最少转账结算方案'}</h3>
      <button id="copy-settlement-btn" class="btn btn-secondary btn-sm">复制结算文案</button>
    </div>
    ${transfersHtml}
    <h3 style="margin:18px 0 8px;font-size:15px">成员净余额</h3>
    <div>${membersHtml}</div>
    <h3 style="margin:18px 0 8px;font-size:15px">已完成的还款记录 · ${activeSettlements.length}</h3>
    <div>${settlementsHtml}</div>
  `;

  $('#copy-settlement-btn').addEventListener('click', () => {
    const uid = getCurrentUserIdForLedger(ledger);
    const lines = [`【${getLedgerDisplayName(ledger, uid)}】Splitmeow 结算清单`];
    if (transfers.length === 0) lines.push('全部已结清！');
    else transfers.forEach((t) => lines.push(`• ${memberMap[t.from]?.name} → ${memberMap[t.to]?.name}：${formatCents(t.amountCents, ledger.currency)}`));
    navigator.clipboard?.writeText(lines.join('\n')).then(
      () => showToast('已复制结算清单'),
      () => showToast('请手动复制结算明细')
    );
  });

  $('#tab-content').querySelectorAll('[data-settle-idx]').forEach((btn) => {
    btn.addEventListener('click', () => openSettleModal(transfers[Number(btn.dataset.settleIdx)]));
  });
}

function renderActivityTab(ledger) {
  const deletedExpenses = ledger.expenses.filter((e) => e.deletedAt);
  const deletedSection =
    deletedExpenses.length === 0
      ? ''
      : `
        <div style="margin-bottom:16px;padding:12px;border-radius:12px;background:var(--warning-soft)">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--warning)">已删除账单</div>
          ${deletedExpenses
            .map(
              (e) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0">
                <span style="font-size:13px">${esc(e.title)} · ${formatCents(e.amountCents, ledger.currency)}</span>
                <button class="btn btn-secondary btn-sm" data-restore-exp="${esc(e.id)}">恢复</button>
              </div>
            `
            )
            .join('')}
        </div>
      `;

  const logsHtml =
    ledger.activity.length === 0
      ? `<p class="text-muted">暂无动态记录。</p>`
      : ledger.activity
          .map(
            (a) => `
            <div class="balance-row">
              <span style="font-size:14px">${esc(a.summary)}</span>
              <span class="text-muted" style="font-size:12px;white-space:nowrap">${esc(a.timestamp)}</span>
            </div>
          `
          )
          .join('');

  $('#tab-content').innerHTML = `${deletedSection}${logsHtml}`;
  $('#tab-content').querySelectorAll('[data-restore-exp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = ledger.expenses.find((e) => e.id === btn.dataset.restoreExp);
      if (exp) {
        exp.deletedAt = null;
        showToast('账单已恢复');
        persistLedger(ledger);
      }
    });
  });
}

function render() {
  renderAuthControls();

  const selected = getSelectedLedger();
  const isDetail = Boolean(selected);

  $('#top-page-nav').classList.toggle('hidden', isDetail);
  $('#bottom-tab-bar').classList.toggle('hidden', isDetail);
  $('#fab-add-btn').classList.toggle('hidden', !isDetail);

  $('#view-friends').classList.toggle('hidden', isDetail || activePage !== 'friends');
  $('#view-groups').classList.toggle('hidden', isDetail || activePage !== 'groups');
  $('#view-detail').classList.toggle('hidden', !isDetail);

  document.querySelectorAll('[data-page]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === activePage);
  });

  if (!isDetail) {
    renderListPages();
    return;
  }

  const balances = calculateNetBalances(selected.members, selected.expenses, selected.settlements);
  const transfers = simplifyDebts(balances);
  renderHero(selected, balances, transfers);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  });

  if (activeTab === 'expenses') renderExpensesTab(selected);
  else if (activeTab === 'balances') renderBalancesTab(selected, balances, transfers);
  else renderActivityTab(selected);
}

function openSettleModal(transfer) {
  const ledger = getSelectedLedger();
  if (!ledger) return;
  const mMap = Object.fromEntries(ledger.members.map((m) => [m.id, m.name]));
  pendingTransfer = transfer;
  $('#settle-modal-desc').innerHTML = `<strong>${esc(mMap[transfer.from])}</strong> 向 <strong>${esc(mMap[transfer.to])}</strong> 还款`;
  $('#settle-modal-amount').value = (transfer.amountCents / 100).toFixed(2);
  $('#settle-modal').classList.remove('hidden');
}

function openFriendModal() {
  $('#friend-unregistered-note').classList.add('hidden');
  $('#friend-form').reset();
  if (cloudUser) {
    $('#friend-auth-gate').classList.add('hidden');
    $('#friend-form').classList.remove('hidden');
    $('#friend-direct-invite-box').classList.remove('hidden');
  } else {
    $('#friend-auth-gate').classList.remove('hidden');
    $('#friend-form').classList.add('hidden');
    $('#friend-direct-invite-box').classList.add('hidden');
  }
  $('#friend-modal').classList.remove('hidden');
}

function openGroupModal() {
  $('#group-form').reset();
  if (!cloudUser) {
    $('#group-auth-gate').classList.remove('hidden');
    $('#group-form').classList.add('hidden');
  } else {
    $('#group-auth-gate').classList.add('hidden');
    $('#group-form').classList.remove('hidden');
    const picker = $('#group-friends-picker');
    if (friendships.length === 0) {
      picker.innerHTML = '<p class="text-muted" style="margin:0;font-size:12px">还没有已添加的好友，建好群后也可以直接复制群邀请链接发给朋友。</p>';
    } else {
      picker.innerHTML = friendships
        .map((fs) => {
          const other = (fs.members || []).find((m) => m.id !== cloudUser.uid);
          if (!other) return '';
          return `
            <label class="split-item" style="cursor:pointer">
              <span style="display:flex;align-items:center;gap:8px">
                <input type="checkbox" data-invite-friend-uid="${esc(other.id)}" data-invite-friend-name="${esc(other.name)}" data-friendship-id="${esc(fs.id)}" />
                ${renderAvatarHtml(other.name, other.id, 'ios-avatar-sm')}
                <span>${esc(other.name)}</span>
              </span>
              <span class="text-muted" style="font-size:12px">直接拉进群</span>
            </label>
          `;
        })
        .join('');
    }
  }
  $('#group-modal').classList.remove('hidden');
}

function setSplitMode(mode, { resetPreset = false } = {}) {
  const normalized = ['equal', 'shares', 'exact', 'percent'].includes(mode) ? mode : 'equal';
  $('#exp-split-mode').value = normalized;
  document.querySelectorAll('.split-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.splitMode === normalized);
  });
  if (resetPreset && $('#direct-preset')) {
    $('#direct-preset').value = 'custom';
  }
}

function getCheckedParticipantIds(ledger) {
  const boxes = [...document.querySelectorAll('[data-part-id]')];
  if (boxes.length === 0) return ledger.members.map((m) => m.id);
  return boxes.filter((el) => el.checked).map((el) => el.dataset.partId);
}

function openExpenseModal(expenseId = null) {
  const ledger = getSelectedLedger();
  if (!ledger) return;
  const uid = getCurrentUserIdForLedger(ledger);
  editingExpenseId = expenseId;
  const existing = expenseId ? ledger.expenses.find((e) => e.id === expenseId) : null;

  $('#exp-modal-title').textContent = existing
    ? '编辑账单'
    : ledger.type === 'direct'
    ? `与 ${getLedgerDisplayName(ledger, uid)} 记一笔`
    : `在「${ledger.name}」记一笔`;
  $('#exp-title').value = existing ? existing.title : '';
  $('#exp-amount').value = existing ? (existing.amountCents / 100).toFixed(2) : '';
  $('#exp-date').value = existing ? existing.date : new Date().toISOString().slice(0, 10);
  $('#exp-category').value = existing ? existing.category : 'food';
  $('#exp-notes').value = existing ? existing.notes || '' : '';

  const initialMode = existing
    ? existing.splitMode === 'full'
      ? 'equal'
      : existing.splitMode || 'equal'
    : 'equal';
  setSplitMode(initialMode);

  const presetWrap = $('#direct-preset-wrap');
  if (ledger.type === 'direct' && ledger.members.length === 2) {
    presetWrap.style.display = 'block';
    const [m0, m1] = ledger.members;
    $('#direct-preset').innerHTML = `
      <option value="custom">自定义分摊</option>
      <option value="m0_equal">${esc(m0.name)} 付款，两人平均分</option>
      <option value="m1_equal">${esc(m1.name)} 付款，两人平均分</option>
      <option value="m0_full_m1">${esc(m0.name)} 付款，${esc(m1.name)} 承担全额</option>
      <option value="m1_full_m0">${esc(m1.name)} 付款，${esc(m0.name)} 承担全额</option>
    `;
    $('#direct-preset').value = 'custom';
  } else {
    presetWrap.style.display = 'none';
  }

  $('#exp-payer').innerHTML = ledger.members
    .map(
      (m) =>
        `<option value="${esc(m.id)}" ${(existing ? existing.paidBy : uid) === m.id ? 'selected' : ''}>${esc(m.name)}</option>`
    )
    .join('');

  const initialChecked = existing
    ? Object.keys(existing.splits || {})
    : ledger.members.map((m) => m.id);
  renderSplitInputs(ledger, existing, initialChecked);
  $('#expense-modal').classList.remove('hidden');
}

function renderSplitInputs(ledger, existing = null, preserveCheckedIds = null) {
  if (!ledger) return;
  const mode = $('#exp-split-mode').value || 'equal';
  const checkedSet = new Set(
    preserveCheckedIds !== null
      ? preserveCheckedIds
      : getCheckedParticipantIds(ledger)
  );
  const currencySymbol = (CURRENCIES[ledger.currency] || CURRENCIES.USD).symbol;
  const checkedList = ledger.members.filter((m) => checkedSet.has(m.id));
  const equalBpsBase = checkedList.length > 0 ? Math.floor(10000 / checkedList.length) : 0;
  let equalBpsRem = checkedList.length > 0 ? 10000 - equalBpsBase * checkedList.length : 0;
  const defaultPercents = {};
  for (const m of checkedList) {
    const bps = equalBpsBase + (equalBpsRem > 0 ? 1 : 0);
    if (equalBpsRem > 0) equalBpsRem -= 1;
    defaultPercents[m.id] = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
  }

  const container = $('#split-members-list');
  container.innerHTML = ledger.members
    .map((m) => {
      const checked = checkedSet.has(m.id);
      const exactVal = existing && existing.splits?.[m.id] ? (existing.splits[m.id] / 100).toFixed(2) : '';
      const shareVal = existing && existing.shares?.[m.id] !== undefined
        ? Math.max(0, Math.round(Number(existing.shares[m.id])))
        : checked
        ? 1
        : 0;
      const pctVal = existing && existing.percents?.[m.id] !== undefined
        ? existing.percents[m.id]
        : checked
        ? defaultPercents[m.id] || ''
        : '';

      let rightHtml = '';
      if (mode === 'exact') {
        rightHtml = `
          <div class="split-input-group">
            <div class="split-input-box ${checked ? '' : 'is-disabled'}">
              <span class="split-input-unit">${esc(currencySymbol)}</span>
              <input type="number" step="0.01" min="0" inputmode="decimal" data-exact-for="${esc(m.id)}" value="${checked ? esc(exactVal) : ''}" placeholder="0.00" ${checked ? '' : 'disabled'} />
            </div>
          </div>
        `;
      } else if (mode === 'shares') {
        rightHtml = `
          <div class="split-input-group">
            <div class="split-input-box ${checked ? '' : 'is-disabled'}">
              <input type="number" step="1" min="0" inputmode="numeric" data-share-for="${esc(m.id)}" value="${checked ? esc(shareVal) : '0'}" ${checked ? '' : 'disabled'} />
              <span class="split-input-unit">份</span>
            </div>
            <span class="split-preview-amt" data-preview-for="${esc(m.id)}">--</span>
          </div>
        `;
      } else if (mode === 'percent') {
        rightHtml = `
          <div class="split-input-group">
            <div class="split-input-box ${checked ? '' : 'is-disabled'}">
              <input type="number" step="0.01" min="0" max="100" inputmode="decimal" data-percent-for="${esc(m.id)}" value="${checked ? esc(pctVal) : ''}" placeholder="0" ${checked ? '' : 'disabled'} />
              <span class="split-input-unit">%</span>
            </div>
            <span class="split-preview-amt" data-preview-for="${esc(m.id)}">--</span>
          </div>
        `;
      } else {
        rightHtml = `<span class="split-preview-amt" data-preview-for="${esc(m.id)}">平均分</span>`;
      }

      return `
        <div class="split-item">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;min-width:0">
            <input type="checkbox" data-part-id="${esc(m.id)}" ${checked ? 'checked' : ''} />
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.name)}</span>
          </label>
          ${rightHtml}
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-part-id]').forEach((box) => {
    box.addEventListener('change', () => {
      if ($('#direct-preset')) $('#direct-preset').value = 'custom';
      const id = box.dataset.partId;
      const checked = box.checked;
      const input =
        container.querySelector(`[data-exact-for="${id}"]`) ||
        container.querySelector(`[data-share-for="${id}"]`) ||
        container.querySelector(`[data-percent-for="${id}"]`);
      if (input) {
        input.disabled = !checked;
        input.closest('.split-input-box')?.classList.toggle('is-disabled', !checked);
        if (checked && input.hasAttribute('data-share-for') && (!input.value || input.value === '0')) {
          input.value = '1';
        }
        if (!checked && input.hasAttribute('data-share-for')) {
          input.value = '0';
        }
        if (!checked && (input.hasAttribute('data-exact-for') || input.hasAttribute('data-percent-for'))) {
          input.value = '';
        }
      }
      updateSplitLiveSummary(ledger);
    });
  });

  container.querySelectorAll('input[type="number"]').forEach((inp) => {
    inp.addEventListener('input', () => {
      if ($('#direct-preset')) $('#direct-preset').value = 'custom';
      updateSplitLiveSummary(ledger);
    });
  });

  updateSplitLiveSummary(ledger);
}

function quickFillSplitInputs(ledger) {
  if (!ledger) return;
  const mode = $('#exp-split-mode').value || 'equal';
  const checkedIds = getCheckedParticipantIds(ledger);
  if (checkedIds.length === 0) return showToast('请先勾选至少 1 位参与成员');

  if (mode === 'exact') {
    const amountCents = toCents($('#exp-amount').value);
    if (!amountCents) return showToast('请先输入账单总金额');
    const splits = computeSplits({ totalCents: amountCents, mode: 'equal', participantIds: checkedIds });
    for (const id of checkedIds) {
      const inp = document.querySelector(`[data-exact-for="${id}"]`);
      if (inp) inp.value = (splits[id] / 100).toFixed(2);
    }
  } else if (mode === 'percent') {
    const base = Math.floor(10000 / checkedIds.length);
    let rem = 10000 - base * checkedIds.length;
    for (const id of checkedIds) {
      const bps = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      const inp = document.querySelector(`[data-percent-for="${id}"]`);
      if (inp) inp.value = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
    }
  } else if (mode === 'shares') {
    for (const id of checkedIds) {
      const inp = document.querySelector(`[data-share-for="${id}"]`);
      if (inp) inp.value = '1';
    }
  }
  updateSplitLiveSummary(ledger);
}

function updateSplitLiveSummary(ledger) {
  const summaryEl = $('#split-live-summary');
  if (!summaryEl || !ledger) return;

  const mode = $('#exp-split-mode').value || 'equal';
  const amountCents = toCents($('#exp-amount').value);
  const checkedIds = getCheckedParticipantIds(ledger);
  const cur = ledger.currency || 'USD';

  const setPreviews = (splitsMap) => {
    for (const m of ledger.members) {
      const el = document.querySelector(`[data-preview-for="${m.id}"]`);
      if (!el) continue;
      if (!checkedIds.includes(m.id)) {
        el.textContent = formatCents(0, cur);
      } else if (splitsMap && splitsMap[m.id] !== undefined) {
        el.textContent = formatCents(splitsMap[m.id], cur);
      } else {
        el.textContent = '--';
      }
    }
  };

  summaryEl.className = 'split-live-summary';
  if (checkedIds.length === 0) {
    setPreviews(null);
    summaryEl.classList.add('is-error');
    summaryEl.innerHTML = '<span>请至少勾选 1 位分摊成员</span>';
    return;
  }

  if (mode === 'equal') {
    if (amountCents) {
      const splits = computeSplits({ totalCents: amountCents, mode: 'equal', participantIds: checkedIds });
      setPreviews(splits);
      const avg = formatCents(Math.round(amountCents / checkedIds.length), cur);
      summaryEl.classList.add('is-valid');
      summaryEl.innerHTML = `<span>已选 ${checkedIds.length} 人平均分 · 每人约 ${avg}</span>`;
    } else {
      setPreviews(null);
      summaryEl.innerHTML = `<span>已选 ${checkedIds.length} 人平均分 · 输入金额后自动计算</span>`;
    }
    return;
  }

  if (mode === 'shares') {
    const sharesMap = {};
    let hasInvalid = false;
    let totalShares = 0;
    for (const id of checkedIds) {
      const raw = (document.querySelector(`[data-share-for="${id}"]`)?.value ?? '').trim();
      if (!/^\d+$/.test(raw)) {
        hasInvalid = true;
      } else {
        const n = Number(raw);
        sharesMap[id] = n;
        totalShares += n;
      }
    }
    if (hasInvalid) {
      setPreviews(null);
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = '<span>每人份额必须是非负整数</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">重置为 1 份</button>';
    } else if (totalShares <= 0) {
      setPreviews(null);
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = '<span>总份数必须大于 0</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">重置为 1 份</button>';
    } else {
      if (amountCents) {
        const splits = computeSplits({ totalCents: amountCents, mode: 'shares', participantIds: checkedIds, sharesMap });
        setPreviews(splits);
      } else {
        setPreviews(null);
      }
      summaryEl.classList.add('is-valid');
      summaryEl.innerHTML = `<span>共 ${totalShares} 份 · 按整数份额精确分摊</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">全设为 1 份</button>`;
    }
    $('#split-quick-fill-btn')?.addEventListener('click', () => quickFillSplitInputs(ledger));
    return;
  }

  if (mode === 'exact') {
    let sum = 0;
    let hasInvalid = false;
    for (const id of checkedIds) {
      const raw = (document.querySelector(`[data-exact-for="${id}"]`)?.value ?? '').trim();
      if (raw === '') continue;
      const c = toCents(raw, { allowZero: true });
      if (c === null) {
        hasInvalid = true;
      } else {
        sum += c;
      }
    }
    if (hasInvalid) {
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = '<span>金额格式有误，最多保留两位小数</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>';
    } else if (!amountCents) {
      summaryEl.innerHTML = `<span>已输入 ${formatCents(sum, cur)} · 请先填写上方总金额</span>`;
    } else if (sum === amountCents) {
      summaryEl.classList.add('is-valid');
      summaryEl.innerHTML = `<span>已分配 ${formatCents(sum, cur)} / ${formatCents(amountCents, cur)} · 合计正确</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>`;
    } else if (sum < amountCents) {
      summaryEl.classList.add('is-warn');
      summaryEl.innerHTML = `<span>已分配 ${formatCents(sum, cur)} · 还差 ${formatCents(amountCents - sum, cur)}</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>`;
    } else {
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = `<span>已分配 ${formatCents(sum, cur)} · 超出 ${formatCents(sum - amountCents, cur)}</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>`;
    }
    $('#split-quick-fill-btn')?.addEventListener('click', () => quickFillSplitInputs(ledger));
    return;
  }

  if (mode === 'percent') {
    const percentsMap = {};
    let totalBps = 0;
    let hasInvalid = false;
    for (const id of checkedIds) {
      const raw = (document.querySelector(`[data-percent-for="${id}"]`)?.value ?? '').trim();
      if (raw === '') {
        percentsMap[id] = 0;
        continue;
      }
      if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
        hasInvalid = true;
      } else {
        const bps = Math.round(Number(raw) * 100);
        if (bps < 0 || bps > 10000) hasInvalid = true;
        else {
          percentsMap[id] = Number(raw);
          totalBps += bps;
        }
      }
    }
    const fmtPct = (bps) => `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
    if (hasInvalid) {
      setPreviews(null);
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = '<span>百分比必须在 0% 到 100% 之间</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>';
    } else if (totalBps === 10000) {
      if (amountCents) {
        const splits = computeSplits({ totalCents: amountCents, mode: 'percent', participantIds: checkedIds, percentsMap });
        setPreviews(splits);
      } else {
        setPreviews(null);
      }
      summaryEl.classList.add('is-valid');
      summaryEl.innerHTML = '<span>已分配 100% · 合计正确</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>';
    } else if (totalBps < 10000) {
      setPreviews(null);
      summaryEl.classList.add('is-warn');
      summaryEl.innerHTML = `<span>已分配 ${fmtPct(totalBps)} · 还差 ${fmtPct(10000 - totalBps)}</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>`;
    } else {
      setPreviews(null);
      summaryEl.classList.add('is-error');
      summaryEl.innerHTML = `<span>已分配 ${fmtPct(totalBps)} · 超出 ${fmtPct(totalBps - 10000)}</span><button type="button" id="split-quick-fill-btn" class="split-quick-fill-btn">平均填入</button>`;
    }
    $('#split-quick-fill-btn')?.addEventListener('click', () => quickFillSplitInputs(ledger));
  }
}

function applyDirectPreset(ledger) {
  if (!ledger || ledger.type !== 'direct' || ledger.members.length !== 2) return;
  const preset = $('#direct-preset').value;
  if (preset === 'custom') return;
  const [m0, m1] = ledger.members;
  if (preset === 'm0_equal') {
    $('#exp-payer').value = m0.id;
    setSplitMode('equal');
    renderSplitInputs(ledger, null, [m0.id, m1.id]);
  } else if (preset === 'm1_equal') {
    $('#exp-payer').value = m1.id;
    setSplitMode('equal');
    renderSplitInputs(ledger, null, [m0.id, m1.id]);
  } else if (preset === 'm0_full_m1') {
    $('#exp-payer').value = m0.id;
    setSplitMode('equal');
    renderSplitInputs(ledger, null, [m1.id]);
  } else if (preset === 'm1_full_m0') {
    $('#exp-payer').value = m1.id;
    setSplitMode('equal');
    renderSplitInputs(ledger, null, [m0.id]);
  }
}

function handleSaveExpense(ev) {
  ev.preventDefault();
  const ledger = getSelectedLedger();
  if (!ledger) return;
  const uid = getCurrentUserIdForLedger(ledger);
  const title = $('#exp-title').value.trim();
  const amountCents = toCents($('#exp-amount').value);
  if (!title) return showToast('请输入账单名称');
  if (!amountCents) return showToast('请输入大于 0 的有效金额');

  let mode = $('#exp-split-mode').value || 'equal';
  const paidBy = $('#exp-payer').value;
  const participantIds = [...document.querySelectorAll('[data-part-id]:checked')].map((el) => el.dataset.partId);
  const exactCentsMap = {};
  const sharesMap = {};
  const percentsMap = {};

  if (mode === 'exact') {
    for (const id of participantIds) {
      const raw = (document.querySelector(`[data-exact-for="${id}"]`)?.value ?? '').trim();
      const c = toCents(raw === '' ? '0' : raw, { allowZero: true });
      if (c === null) return showToast('请检查指定金额格式，最多保留两位小数');
      exactCentsMap[id] = c;
    }
  } else if (mode === 'shares') {
    for (const id of participantIds) {
      const raw = (document.querySelector(`[data-share-for="${id}"]`)?.value ?? '').trim();
      if (!/^\d+$/.test(raw)) return showToast('每人份额必须是非负整数');
      sharesMap[id] = Number(raw);
    }
  } else if (mode === 'percent') {
    for (const id of participantIds) {
      const raw = (document.querySelector(`[data-percent-for="${id}"]`)?.value ?? '').trim();
      if (raw !== '' && !/^\d+(\.\d{1,2})?$/.test(raw)) {
        return showToast('百分比格式有误，请输入 0 到 100 的数字');
      }
      percentsMap[id] = raw === '' ? 0 : Number(raw);
    }
  }

  let splits;
  try {
    splits = computeSplits({
      totalCents: amountCents,
      mode,
      participantIds,
      exactCentsMap,
      sharesMap,
      percentsMap,
      currency: ledger.currency,
    });
  } catch (err) {
    return showToast(err.message);
  }

  const date = $('#exp-date').value || new Date().toISOString().slice(0, 10);
  const category = $('#exp-category').value;
  const notes = $('#exp-notes').value.trim();
  const actorName = ledger.members.find((m) => m.id === uid)?.name || '成员';

  if (editingExpenseId) {
    const exp = ledger.expenses.find((e) => e.id === editingExpenseId);
    if (exp) {
      Object.assign(exp, {
        title,
        amountCents,
        paidBy,
        date,
        category,
        notes,
        splitMode: mode,
        splits,
        shares: sharesMap,
        percents: percentsMap,
      });
      ledger.activity.unshift({
        id: `act_${Date.now()}`,
        summary: `${actorName} 更新了「${title}」· ${formatCents(amountCents, ledger.currency)}`,
        timestamp: new Date().toISOString().slice(0, 10),
      });
    }
  } else {
    ledger.expenses.unshift({
      id: `exp_${Date.now()}`,
      title,
      category,
      amountCents,
      paidBy,
      date,
      splitMode: mode,
      splits,
      shares: sharesMap,
      percents: percentsMap,
      notes,
      settledAt: null,
      settledBySettlementIds: [],
      createdAt: new Date().toISOString(),
      deletedAt: null,
    });
    ledger.activity.unshift({
      id: `act_${Date.now()}`,
      summary: `${actorName} 添加了「${title}」· ${formatCents(amountCents, ledger.currency)}`,
      timestamp: new Date().toISOString().slice(0, 10),
    });
  }

  $('#expense-modal').classList.add('hidden');
  showToast(editingExpenseId ? '账单已更新' : '已记账');
  persistLedger(ledger);
}

function softDeleteExpense(id) {
  const ledger = getSelectedLedger();
  if (!ledger) return;
  const exp = ledger.expenses.find((e) => e.id === id);
  if (!exp) return;
  exp.deletedAt = new Date().toISOString();
  ledger.activity.unshift({
    id: `act_${Date.now()}`,
    summary: `删除了「${exp.title}」· ${formatCents(exp.amountCents, ledger.currency)}`,
    timestamp: new Date().toISOString().slice(0, 10),
  });
  showToast('已移入动态日志');
  persistLedger(ledger);
}

async function handleSignInClick() {
  if (!cloudAdapter) return showToast('云端尚未就绪，请刷新重试');
  try {
    await cloudAdapter.signInWithGoogle();
    showToast('Google 登录成功');
  } catch (err) {
    showToast(`登录失败：${err.message}`);
  }
}

async function tryHandlePendingLinks(user) {
  if (!cloudAdapter || !user) return;
  if (pendingFriendInviteCode) {
    const code = pendingFriendInviteCode;
    pendingFriendInviteCode = '';
    try {
      const ledgerId = await cloudAdapter.claimFriendInvite(code, user);
      selectedLedgerId = ledgerId;
      activePage = 'friends';
      window.history.replaceState({}, '', window.location.pathname);
      showToast('已通过邀请链接成为好友');
    } catch (err) {
      showToast(err.message);
    }
  }
  if (pendingGroupJoinCode) {
    const code = pendingGroupJoinCode;
    pendingGroupJoinCode = '';
    try {
      const ledgerId = await cloudAdapter.joinGroupByInviteCode(code, user);
      selectedLedgerId = ledgerId;
      activePage = 'groups';
      window.history.replaceState({}, '', window.location.pathname);
      showToast('已通过邀请链接加入群组');
    } catch (err) {
      showToast(err.message);
    }
  }
}

let authFallbackTimer = null;

async function initCloud() {
  const cfg = getSavedFirebaseConfig();
  if (!cfg) {
    authResolved = true;
    if (!cachedSessionUser) {
      state = await localStore.loadState();
      render();
    }
    return;
  }
  try {
    cloudAdapter = new FirebaseSparkAdapter(cfg);
    await cloudAdapter.init();
    cloudAdapter.onAuthChange(async (user) => {
      if (authFallbackTimer) {
        clearTimeout(authFallbackTimer);
        authFallbackTimer = null;
      }
      authResolved = true;
      const prevCachedUid = cachedSessionUser?.uid || null;
      cloudUser = user;
      cachedSessionUser = null;

      if (user) {
        if (prevCachedUid && prevCachedUid !== user.uid) {
          state = { activeUserId: user.uid, ledgers: [] };
          friendships = [];
          selectedLedgerId = null;
        } else {
          state.activeUserId = user.uid;
        }
        renderAuthControls();

        // Subscribe immediately in parallel so real data arrives with minimum latency
        cloudAdapter.subscribeUserData(user.uid, {
          onLedgers: (remoteLedgers) => {
            state.ledgers = remoteLedgers;
            if (selectedLedgerId && !state.ledgers.some((l) => l.id === selectedLedgerId)) {
              selectedLedgerId = null;
            }
            writeCloudCache();
            render();
          },
          onFriendships: (rows) => {
            friendships = rows;
            writeCloudCache();
            render();
          },
          onIncomingRequests: (rows) => {
            incomingRequests = rows;
            render();
          },
          onOutgoingRequests: (rows) => {
            outgoingRequests = rows;
            render();
          },
          onSentFriendInvites: (rows) => {
            sentFriendInvites = rows;
            render();
          },
          onGroupInvites: (rows) => {
            groupInvites = rows;
            render();
          },
          onError: (err) => showToast(`云端同步受限：${err.message}`),
        });

        cloudAdapter.ensureUserProfile(user).catch((err) => {
          showToast(`档案同步失败：${err.message}`);
        });
        cloudAdapter.recordAnalyticsVisit(user).catch(() => {});
        tryHandlePendingLinks(user).catch(() => {});
      } else {
        clearCloudCache();
        friendships = [];
        incomingRequests = [];
        outgoingRequests = [];
        sentFriendInvites = [];
        groupInvites = [];
        state = await localStore.loadState();
        selectedLedgerId = null;
        render();
      }
    });
  } catch (err) {
    authResolved = true;
    if (!cachedSessionUser) {
      state = await localStore.loadState();
      render();
    }
    showToast(`云端初始化失败：${err.message}`);
  }
}

async function init() {
  if (window.location.hostname === 'splitmeow.web.app') {
    window.location.replace(
      `https://splitmeow.firebaseapp.com${window.location.pathname}${window.location.search}${window.location.hash}`
    );
    return;
  }

  const cached = readCloudCache();
  if (cached) {
    cachedSessionUser = {
      uid: cached.uid,
      displayName: cached.displayName || '',
      email: cached.email || '',
    };
    state = {
      activeUserId: cached.uid,
      ledgers: Array.isArray(cached.ledgers) ? cached.ledgers : [],
    };
    friendships = Array.isArray(cached.friendships) ? cached.friendships : [];
  } else {
    state = { activeUserId: 'u_me', ledgers: [] };
    authFallbackTimer = setTimeout(async () => {
      if (!authResolved && !cloudUser && !cachedSessionUser) {
        authResolved = true;
        state = await localStore.loadState();
        render();
      }
    }, 2500);
  }

  document.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  $('#back-to-list-btn').addEventListener('click', closeLedgerDetail);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      render();
    });
  });

  $('#google-auth-btn').addEventListener('click', async () => {
    if (!cloudAdapter) return showToast('云端尚未就绪，请刷新重试');
    if (cloudUser || cachedSessionUser) {
      clearCloudCache();
      cachedSessionUser = null;
      await cloudAdapter.signOut();
      showToast('已退出登录');
    } else {
      await handleSignInClick();
    }
  });

  $('#banner-login-btn').addEventListener('click', handleSignInClick);
  $('#friend-gate-login-btn').addEventListener('click', async () => {
    await handleSignInClick();
    $('#friend-modal').classList.add('hidden');
  });
  $('#group-gate-login-btn').addEventListener('click', async () => {
    await handleSignInClick();
    $('#group-modal').classList.add('hidden');
  });

  let lastQuickInviteUrl = '';
  let lastQuickInviteCode = '';
  function showQuickInviteLink(code) {
    const url = `${baseAppUrl()}?friend=${encodeURIComponent(code)}`;
    lastQuickInviteCode = code;
    lastQuickInviteUrl = url;
    $('#quick-invite-url-input').value = url;
    $('#quick-invite-result').classList.remove('hidden');
    $('#quick-share-btn').classList.toggle('hidden', typeof navigator.share !== 'function');
    $('#quick-create-invite-btn').textContent = '生成新的邀请链接';
  }
  $('#join-code-btn').addEventListener('click', () => {
    const activeReusable = sentFriendInvites.find((inv) => inv.reusable === true);
    if (activeReusable) {
      showQuickInviteLink(activeReusable.code);
    } else {
      lastQuickInviteCode = '';
      lastQuickInviteUrl = '';
      $('#quick-invite-result').classList.add('hidden');
      $('#quick-create-invite-btn').textContent = '生成并复制邀请链接';
    }
    $('#join-modal').classList.remove('hidden');
  });
  $('#close-join-modal').addEventListener('click', () => $('#join-modal').classList.add('hidden'));
  $('#quick-create-invite-btn').addEventListener('click', async () => {
    if (!cloudAdapter || !cloudUser) return showToast('请先用 Google 登录');
    const currency = $('#quick-invite-currency').value;
    try {
      const code = await cloudAdapter.createFriendInviteLink(cloudUser, currency);
      showQuickInviteLink(code);
      await navigator.clipboard?.writeText(`来 Splitmeow 加我好友一起记账：${lastQuickInviteUrl}`).catch(() => {});
      showToast('已生成并复制可重复使用的邀请链接');
    } catch (err) {
      showToast(err.message);
    }
  });
  $('#quick-copy-again-btn').addEventListener('click', async () => {
    if (!lastQuickInviteUrl) return;
    await navigator.clipboard?.writeText(`来 Splitmeow 加我好友一起记账：${lastQuickInviteUrl}`).catch(() => {});
    showToast('已复制好友邀请链接');
  });
  $('#quick-share-btn').addEventListener('click', async () => {
    if (!lastQuickInviteUrl || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: 'Splitmeow 好友邀请',
        text: '来 Splitmeow 加我好友一起记账',
        url: lastQuickInviteUrl,
      });
    } catch {}
  });
  $('#quick-revoke-invite-btn').addEventListener('click', async () => {
    if (!cloudAdapter || !lastQuickInviteCode) return;
    try {
      await cloudAdapter.revokeFriendInvite(lastQuickInviteCode);
      lastQuickInviteCode = '';
      lastQuickInviteUrl = '';
      $('#quick-invite-result').classList.add('hidden');
      $('#quick-create-invite-btn').textContent = '生成并复制邀请链接';
      showToast('已撤销该邀请链接');
    } catch (err) {
      showToast(err.message);
    }
  });
  $('#join-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!cloudAdapter || !cloudUser) return showToast('请先用 Google 登录');
    const code = $('#join-code-input').value.trim().toUpperCase();
    try {
      let ledgerId;
      if (code.startsWith('FR-')) {
        ledgerId = await cloudAdapter.claimFriendInvite(code, cloudUser);
        activePage = 'friends';
        showToast('已添加为好友');
      } else {
        ledgerId = await cloudAdapter.joinGroupByInviteCode(code, cloudUser);
        activePage = 'groups';
        showToast('已加入群组');
      }
      selectedLedgerId = ledgerId;
      $('#join-modal').classList.add('hidden');
      $('#join-form').reset();
    } catch (err) {
      showToast(err.message);
    }
  });

  function openGroupInviteModal() {
    const ledger = getSelectedLedger();
    if (!ledger || ledger.type !== 'group') return;
    if (!cloudAdapter || !cloudUser) {
      return showToast('请先用 Google 登录再邀请好友进群');
    }

    const memberIds = new Set(ledger.memberUids || (ledger.members || []).map((m) => m.id));
    $('#group-invite-modal-title').textContent = `添加成员 · ${ledger.name}`;
    renderGroupMemberChips($('#group-invite-current-members'), ledger, { showHeader: true });

    const picker = $('#existing-group-friends-picker');
    const sendBtn = $('#send-existing-group-invites-btn');
    const candidates = friendships
      .map((fs) => {
        const other = (fs.members || []).find((m) => m.id !== cloudUser.uid);
        return other ? { uid: other.id, name: other.name, friendshipId: fs.id } : null;
      })
      .filter((f) => f && !memberIds.has(f.uid));

    if (friendships.length === 0) {
      picker.innerHTML = '<p class="text-muted" style="margin:0;font-size:12px">你还没有已添加的好友，可以直接复制下方的群链接发给朋友。</p>';
      sendBtn.classList.add('hidden');
    } else if (candidates.length === 0) {
      picker.innerHTML = '<p class="text-muted" style="margin:0;font-size:12px">你的好友都已经在这个群组里了，也可以转发下方链接邀请新朋友。</p>';
      sendBtn.classList.add('hidden');
    } else {
      picker.innerHTML = candidates
        .map(
          (f) => `
          <label class="split-item" style="cursor:pointer">
            <span style="display:flex;align-items:center;gap:8px">
              <input type="checkbox" data-existing-invite-uid="${esc(f.uid)}" data-existing-invite-name="${esc(f.name)}" data-existing-friendship-id="${esc(f.friendshipId)}" />
              ${renderAvatarHtml(f.name, f.uid, 'ios-avatar-sm')}
              <span>${esc(f.name)}</span>
            </span>
            <span class="text-muted" style="font-size:12px">直接拉进群</span>
          </label>
        `
        )
        .join('');
      sendBtn.classList.remove('hidden');
    }

    const url = `${baseAppUrl()}?join=${encodeURIComponent(ledger.inviteCode)}`;
    $('#group-invite-link-input').value = url;
    $('#group-share-link-btn').classList.toggle('hidden', typeof navigator.share !== 'function');
    $('#group-invite-modal').classList.remove('hidden');
  }

  $('#copy-invite-btn').addEventListener('click', openGroupInviteModal);
  $('#close-group-invite-modal').addEventListener('click', () => $('#group-invite-modal').classList.add('hidden'));

  $('#group-invite-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const ledger = getSelectedLedger();
    if (!ledger || !cloudAdapter || !cloudUser) return;
    const checked = [...document.querySelectorAll('[data-existing-invite-uid]:checked')].map((el) => ({
      uid: el.dataset.existingInviteUid,
      name: el.dataset.existingInviteName,
      friendshipId: el.dataset.existingFriendshipId,
    }));
    if (checked.length === 0) return showToast('请先勾选至少 1 位好友');

    const btn = $('#send-existing-group-invites-btn');
    btn.disabled = true;
    try {
      for (const f of checked) {
        await cloudAdapter.addConfirmedFriendToGroup(ledger.id, f);
      }
      $('#group-invite-modal').classList.add('hidden');
      showToast(`已将 ${checked.length} 位好友直接加入群组`);
    } catch (err) {
      showToast(`添加失败：${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('#group-copy-link-btn').addEventListener('click', () => {
    const ledger = getSelectedLedger();
    if (!ledger) return;
    const url = `${baseAppUrl()}?join=${encodeURIComponent(ledger.inviteCode)}`;
    const text = `来 Splitmeow 一起记账吧，群组：${ledger.name}\n打开链接并用 Google 登录加入：${url}\n邀请码：${ledger.inviteCode}`;
    navigator.clipboard?.writeText(text).then(
      () => showToast('已复制群组邀请链接'),
      () => showToast(`邀请码：${ledger.inviteCode}`)
    );
  });

  $('#group-share-link-btn').addEventListener('click', async () => {
    const ledger = getSelectedLedger();
    if (!ledger || typeof navigator.share !== 'function') return;
    const url = `${baseAppUrl()}?join=${encodeURIComponent(ledger.inviteCode)}`;
    try {
      await navigator.share({
        title: `Splitmeow 群组邀请 · ${ledger.name}`,
        text: `来 Splitmeow 加入群组「${ledger.name}」一起记账`,
        url,
      });
    } catch {}
  });

  $('#add-expense-btn').addEventListener('click', () => openExpenseModal(null));
  $('#fab-add-btn').addEventListener('click', () => openExpenseModal(null));
  document.querySelectorAll('.split-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSplitMode(btn.dataset.splitMode, { resetPreset: true });
      renderSplitInputs(getSelectedLedger());
    });
  });
  $('#exp-amount').addEventListener('input', () => updateSplitLiveSummary(getSelectedLedger()));
  $('#direct-preset').addEventListener('change', () => applyDirectPreset(getSelectedLedger()));
  $('#exp-payer').addEventListener('change', () => {
    if ($('#direct-preset')) $('#direct-preset').value = 'custom';
  });
  $('#expense-form').addEventListener('submit', handleSaveExpense);
  $('#close-exp-modal').addEventListener('click', () => $('#expense-modal').classList.add('hidden'));

  $('#settle-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!pendingTransfer) return;
    const amountCents = toCents($('#settle-modal-amount').value);
    if (!amountCents) return showToast('请输入有效结清金额');
    const ledger = getSelectedLedger();
    const mMap = Object.fromEntries(ledger.members.map((m) => [m.id, m.name]));
    const { allSettled } = recordLedgerSettlement(ledger, {
      fromMemberId: pendingTransfer.from,
      toMemberId: pendingTransfer.to,
      amountCents,
      note: '一键结清转账',
    });
    ledger.activity.unshift({
      id: `act_${Date.now()}`,
      summary: `${mMap[pendingTransfer.from]} 向 ${mMap[pendingTransfer.to]} 结清了 ${formatCents(amountCents, ledger.currency)}`,
      timestamp: new Date().toISOString().slice(0, 10),
    });
    pendingTransfer = null;
    $('#settle-modal').classList.add('hidden');
    showToast(allSettled ? '已全部结清' : '已记录部分还款');
    persistLedger(ledger);
  });
  $('#close-settle-modal').addEventListener('click', () => $('#settle-modal').classList.add('hidden'));

  // Real-account Add Friend flow
  $('#new-friend-btn').addEventListener('click', openFriendModal);
  $('#close-friend-modal').addEventListener('click', () => $('#friend-modal').classList.add('hidden'));
  $('#friend-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!cloudAdapter || !cloudUser) return openFriendModal();
    const email = $('#new-friend-email').value.trim();
    const currency = $('#new-friend-currency').value;
    $('#friend-unregistered-note').classList.add('hidden');

    try {
      const lookup = await cloudAdapter.lookupUserByEmail(email);
      if (!lookup.found) {
        $('#friend-unregistered-note').classList.remove('hidden');
        return;
      }
      await cloudAdapter.sendFriendRequest(cloudUser, lookup, currency);
      $('#friend-modal').classList.add('hidden');
      $('#friend-form').reset();
      showToast(`已向 ${lookup.displayName} 发送好友申请`);
    } catch (err) {
      showToast(err.message);
    }
  });

  $('#create-friend-invite-btn').addEventListener('click', async () => {
    if (!cloudAdapter || !cloudUser) return;
    const currency = $('#new-friend-currency').value;
    try {
      const existing = sentFriendInvites.find((inv) => inv.reusable === true);
      const code = existing ? existing.code : await cloudAdapter.createFriendInviteLink(cloudUser, currency);
      const url = `${baseAppUrl()}?friend=${encodeURIComponent(code)}`;
      await navigator.clipboard?.writeText(`来 Splitmeow 加我好友一起记账：${url}`).catch(() => {});
      $('#friend-modal').classList.add('hidden');
      showToast('已复制可重复使用的好友邀请链接');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Real-account New Group flow
  $('#new-group-btn').addEventListener('click', openGroupModal);
  $('#close-group-modal').addEventListener('click', () => $('#group-modal').classList.add('hidden'));
  $('#group-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!cloudAdapter || !cloudUser) return openGroupModal();
    const name = $('#new-group-name').value.trim();
    const icon = $('#new-group-icon').value.trim() || 'trip';
    const currency = $('#new-group-currency').value;
    if (!name) return showToast('请输入群组名称');

    const myId = cloudUser.uid;
    const myName = cloudUser.displayName || cloudUser.email?.split('@')[0] || '我';
    const newLedger = {
      id: generateSecureId('grp'),
      type: 'group',
      name,
      icon,
      currency,
      inviteCode: generateInviteCode('GP'),
      createdBy: myId,
      createdAt: new Date().toISOString(),
      memberUids: [myId],
      joinProofs: {},
      members: [{ id: myId, name: myName, color: '#0f766e' }],
      expenses: [],
      settlements: [],
      activity: [{ id: `act_${Date.now()}`, summary: `${myName} 创建了群组「${name}」`, timestamp: new Date().toISOString().slice(0, 10) }],
    };

    const checkedFriends = [...document.querySelectorAll('[data-invite-friend-uid]:checked')].map((el) => ({
      uid: el.dataset.inviteFriendUid,
      name: el.dataset.inviteFriendName,
      friendshipId: el.dataset.friendshipId,
    }));

    try {
      await cloudAdapter.saveLedger(newLedger, myId);
      for (const f of checkedFriends) {
        await cloudAdapter.addConfirmedFriendToGroup(newLedger.id, f);
      }
      selectedLedgerId = newLedger.id;
      activePage = 'groups';
      $('#group-modal').classList.add('hidden');
      $('#group-form').reset();
      showToast(checkedFriends.length > 0 ? `群组已创建，已将 ${checkedFriends.length} 位好友直接加入群组` : '新群组已创建');
    } catch (err) {
      showToast(`创建失败：${err.message}`);
    }
  });

  $('#export-csv-btn').addEventListener('click', () => {
    const ledger = getSelectedLedger();
    if (!ledger) return;
    const csv = exportLedgerToCsv(ledger);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${getLedgerDisplayName(ledger, getCurrentUserIdForLedger(ledger))}_账单.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV 已导出');
  });

  $('#pwa-guide-btn').addEventListener('click', () => $('#pwa-modal').classList.remove('hidden'));
  $('#close-pwa-modal').addEventListener('click', () => $('#pwa-modal').classList.add('hidden'));
  $('#close-exp-detail-modal').addEventListener('click', () => $('#expense-detail-modal').classList.add('hidden'));
  $('#expense-detail-modal').addEventListener('click', (ev) => {
    if (ev.target === $('#expense-detail-modal')) {
      $('#expense-detail-modal').classList.add('hidden');
    }
  });

  if ('serviceWorker' in navigator) {
    let refreshed = false;
    let swReg = null;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshed) return;
      refreshed = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('./sw.js?v=20')
      .then((reg) => {
        swReg = reg;
        reg.update().catch(() => {});
      })
      .catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        swReg?.update().catch(() => {});
      }
    });
  }

  render();
  await initCloud();
}

init();
