/**
 * Storage Adapter Layer (v2)
 * Unified ledger structure supporting both:
 *  - type: 'direct' (1-on-1 friend ledgers)
 *  - type: 'group'  (multi-person group ledgers)
 */

const STORAGE_KEY = 'splitmeow_state_v2';

export function createSeedState() {
  return {
    activeLedgerId: 'dir_lin',
    activeUserId: 'u_me',
    ledgers: [
      // === 1-on-1 Direct Friend Ledgers ===
      {
        id: 'dir_lin',
        type: 'direct',
        name: '小林',
        icon: '👤',
        currency: 'USD',
        inviteCode: 'DM-LIN82',
        createdAt: '2026-12-20T10:00:00Z',
        members: [
          { id: 'u_me', name: '我', color: '#0f766e' },
          { id: 'u_lin', name: '小林', color: '#2563eb' },
        ],
        expenses: [
          {
            id: 'dexp_1',
            title: '一风堂拉面午餐',
            category: 'food',
            amountCents: 4800,
            paidBy: 'u_me',
            date: '2026-12-30',
            splitMode: 'equal',
            splits: { u_me: 2400, u_lin: 2400 },
            notes: 'AA 均分',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-30T13:10:00Z',
            deletedAt: null,
          },
          {
            id: 'dexp_2',
            title: '帮代买 IMAX 电影票',
            category: 'entertainment',
            amountCents: 2250,
            paidBy: 'u_me',
            date: '2026-12-29',
            splitMode: 'full',
            splits: { u_lin: 2250 },
            notes: '我付款，对方欠全额',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-29T19:00:00Z',
            deletedAt: null,
          },
          {
            id: 'dexp_3',
            title: '星巴克咖啡（上周）',
            category: 'food',
            amountCents: 1600,
            paidBy: 'u_lin',
            date: '2026-12-24',
            splitMode: 'equal',
            splits: { u_me: 800, u_lin: 800 },
            notes: '已 Zelle 转账',
            settledAt: '2026-12-25T10:00:00Z',
            settledBySettlementIds: ['dstl_1'],
            createdAt: '2026-12-24T15:30:00Z',
            deletedAt: null,
          },
        ],
        settlements: [
          {
            id: 'dstl_1',
            fromMemberId: 'u_me',
            toMemberId: 'u_lin',
            amountCents: 800,
            linkedExpenseId: 'dexp_3',
            note: '结清单笔账单「星巴克咖啡（上周）」',
            createdAt: '2026-12-25T10:00:00Z',
            deletedAt: null,
          },
        ],
        activity: [
          { id: 'da3', summary: '我 添加了「一风堂拉面午餐」($48.00)', timestamp: '2026-12-30' },
          { id: 'da2', summary: '我 添加了「帮代买 IMAX 电影票」($22.50)', timestamp: '2026-12-29' },
          { id: 'da1', summary: '已结清「星巴克咖啡（上周）」($8.00)', timestamp: '2026-12-25' },
        ],
      },
      {
        id: 'dir_mia',
        type: 'direct',
        name: 'Mia',
        icon: '👤',
        currency: 'USD',
        inviteCode: 'DM-MIA41',
        createdAt: '2026-12-18T10:00:00Z',
        members: [
          { id: 'u_me', name: '我', color: '#0f766e' },
          { id: 'u_mia', name: 'Mia', color: '#db2777' },
        ],
        expenses: [
          {
            id: 'mexp_1',
            title: '机场拼车 Uber',
            category: 'transport',
            amountCents: 6400,
            paidBy: 'u_mia',
            date: '2026-12-30',
            splitMode: 'equal',
            splits: { u_me: 3200, u_mia: 3200 },
            notes: 'SFO -> 市中心',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-30T09:20:00Z',
            deletedAt: null,
          },
          {
            id: 'mexp_2',
            title: 'Trader Joe\'s 代购零食',
            category: 'shopping',
            amountCents: 1950,
            paidBy: 'u_me',
            date: '2026-12-21',
            splitMode: 'full',
            splits: { u_mia: 1950 },
            notes: '已结清',
            settledAt: '2026-12-22T18:00:00Z',
            settledBySettlementIds: ['mstl_1'],
            createdAt: '2026-12-21T16:00:00Z',
            deletedAt: null,
          },
        ],
        settlements: [
          {
            id: 'mstl_1',
            fromMemberId: 'u_mia',
            toMemberId: 'u_me',
            amountCents: 1950,
            linkedExpenseId: 'mexp_2',
            note: '结清单笔账单「Trader Joe\'s 代购零食」',
            createdAt: '2026-12-22T18:00:00Z',
            deletedAt: null,
          },
        ],
        activity: [
          { id: 'ma2', summary: 'Mia 添加了「机场拼车 Uber」($64.00)', timestamp: '2026-12-30' },
          { id: 'ma1', summary: '已结清「Trader Joe\'s 代购零食」($19.50)', timestamp: '2026-12-22' },
        ],
      },
      {
        id: 'dir_jay',
        type: 'direct',
        name: '阿杰',
        icon: '👤',
        currency: 'USD',
        inviteCode: 'DM-JAY09',
        createdAt: '2026-12-10T10:00:00Z',
        members: [
          { id: 'u_me', name: '我', color: '#0f766e' },
          { id: 'u_jay', name: '阿杰', color: '#d97706' },
        ],
        expenses: [
          {
            id: 'jexp_1',
            title: '羽毛球场地费',
            category: 'entertainment',
            amountCents: 3000,
            paidBy: 'u_jay',
            date: '2026-12-19',
            splitMode: 'equal',
            splits: { u_me: 1500, u_jay: 1500 },
            notes: '已 Venmo 结清',
            settledAt: '2026-12-20T12:00:00Z',
            settledBySettlementIds: ['jstl_1'],
            createdAt: '2026-12-19T20:00:00Z',
            deletedAt: null,
          },
        ],
        settlements: [
          {
            id: 'jstl_1',
            fromMemberId: 'u_me',
            toMemberId: 'u_jay',
            amountCents: 1500,
            linkedExpenseId: 'jexp_1',
            note: '结清单笔账单「羽毛球场地费」',
            createdAt: '2026-12-20T12:00:00Z',
            deletedAt: null,
          },
        ],
        activity: [{ id: 'ja1', summary: '已结清「羽毛球场地费」($15.00)', timestamp: '2026-12-20' }],
      },

      // === Multi-Person Group Ledgers ===
      {
        id: 'grp_roadtrip',
        type: 'group',
        name: '一号公路自驾游',
        icon: '🚗',
        currency: 'USD',
        inviteCode: 'HWY1-8K4P',
        createdAt: '2026-12-26T09:00:00Z',
        members: [
          { id: 'u_me', name: '我', color: '#0f766e' },
          { id: 'u_lin', name: '小林', color: '#2563eb' },
          { id: 'u_jay', name: '阿杰', color: '#d97706' },
          { id: 'u_mia', name: 'Mia', color: '#db2777' },
        ],
        expenses: [
          {
            id: 'exp_1',
            title: 'Monterey 海鲜晚餐',
            category: 'food',
            amountCents: 18400,
            paidBy: 'u_me',
            date: '2026-12-29',
            splitMode: 'equal',
            splits: { u_me: 4600, u_lin: 4600, u_jay: 4600, u_mia: 4600 },
            notes: '含小费和税',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-29T20:15:00Z',
            deletedAt: null,
          },
          {
            id: 'exp_2',
            title: 'Big Sur 沿途加油',
            category: 'transport',
            amountCents: 7200,
            paidBy: 'u_lin',
            date: '2026-12-29',
            splitMode: 'equal',
            splits: { u_me: 1800, u_lin: 1800, u_jay: 1800, u_mia: 1800 },
            notes: 'Chevron 满箱',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-29T14:30:00Z',
            deletedAt: null,
          },
          {
            id: 'exp_3',
            title: 'Carmel 海景民宿（2晚）',
            category: 'lodging',
            amountCents: 42000,
            paidBy: 'u_jay',
            date: '2026-12-28',
            splitMode: 'shares',
            shares: { u_me: 1, u_lin: 1, u_jay: 1, u_mia: 1 },
            splits: { u_me: 10500, u_lin: 10500, u_jay: 10500, u_mia: 10500 },
            notes: 'Airbnb 提前预订',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-28T16:00:00Z',
            deletedAt: null,
          },
          {
            id: 'exp_4',
            title: '国家公园门票（提前预付已平摊）',
            category: 'entertainment',
            amountCents: 3600,
            paidBy: 'u_mia',
            date: '2026-12-27',
            splitMode: 'equal',
            splits: { u_me: 900, u_lin: 900, u_jay: 900, u_mia: 900 },
            notes: '出发前已结清',
            settledAt: '2026-12-27T21:00:00Z',
            settledBySettlementIds: ['gstl_1', 'gstl_2', 'gstl_3'],
            createdAt: '2026-12-27T11:20:00Z',
            deletedAt: null,
          },
        ],
        settlements: [
          { id: 'gstl_1', fromMemberId: 'u_me', toMemberId: 'u_mia', amountCents: 900, linkedExpenseId: 'exp_4', note: '结清门票', createdAt: '2026-12-27T21:00:00Z', deletedAt: null },
          { id: 'gstl_2', fromMemberId: 'u_lin', toMemberId: 'u_mia', amountCents: 900, linkedExpenseId: 'exp_4', note: '结清门票', createdAt: '2026-12-27T21:00:00Z', deletedAt: null },
          { id: 'gstl_3', fromMemberId: 'u_jay', toMemberId: 'u_mia', amountCents: 900, linkedExpenseId: 'exp_4', note: '结清门票', createdAt: '2026-12-27T21:00:00Z', deletedAt: null },
        ],
        activity: [
          { id: 'ga4', summary: '我 添加了「Monterey 海鲜晚餐」($184.00)', timestamp: '2026-12-29' },
          { id: 'ga3', summary: '小林 添加了「Big Sur 沿途加油」($72.00)', timestamp: '2026-12-29' },
          { id: 'ga2', summary: '阿杰 添加了「Carmel 海景民宿（2晚）」($420.00)', timestamp: '2026-12-28' },
          { id: 'ga1', summary: '已结清「国家公园门票（提前预付已平摊）」($36.00)', timestamp: '2026-12-27' },
        ],
      },
      {
        id: 'grp_home',
        type: 'group',
        name: '合租公寓日常',
        icon: '🏠',
        currency: 'USD',
        inviteCode: 'HOME-3R9T',
        createdAt: '2026-12-01T10:00:00Z',
        members: [
          { id: 'u_me', name: '我', color: '#0f766e' },
          { id: 'u_chen', name: '小陈', color: '#7c3aed' },
          { id: 'u_zoe', name: 'Zoe', color: '#ea580c' },
        ],
        expenses: [
          {
            id: 'exp_h1',
            title: '12月电费与燃气',
            category: 'utilities',
            amountCents: 13560,
            paidBy: 'u_me',
            date: '2026-12-25',
            splitMode: 'equal',
            splits: { u_me: 4520, u_chen: 4520, u_zoe: 4520 },
            notes: 'PG&E 账单',
            settledAt: null,
            settledBySettlementIds: [],
            createdAt: '2026-12-25T10:00:00Z',
            deletedAt: null,
          },
          {
            id: 'exp_h2',
            title: '11月宽带网费',
            category: 'utilities',
            amountCents: 7500,
            paidBy: 'u_zoe',
            date: '2026-11-28',
            splitMode: 'equal',
            splits: { u_me: 2500, u_chen: 2500, u_zoe: 2500 },
            notes: '已全员结清',
            settledAt: '2026-12-01T12:00:00Z',
            settledBySettlementIds: ['hstl_1', 'hstl_2'],
            createdAt: '2026-11-28T18:10:00Z',
            deletedAt: null,
          },
        ],
        settlements: [
          { id: 'hstl_1', fromMemberId: 'u_me', toMemberId: 'u_zoe', amountCents: 2500, linkedExpenseId: 'exp_h2', note: '结清网费', createdAt: '2026-12-01T12:00:00Z', deletedAt: null },
          { id: 'hstl_2', fromMemberId: 'u_chen', toMemberId: 'u_zoe', amountCents: 2500, linkedExpenseId: 'exp_h2', note: '结清网费', createdAt: '2026-12-01T12:00:00Z', deletedAt: null },
        ],
        activity: [
          { id: 'ha2', summary: '我 添加了「12月电费与燃气」($135.60)', timestamp: '2026-12-25' },
          { id: 'ha1', summary: '已结清「11月宽带网费」($75.00)', timestamp: '2026-12-01' },
        ],
      },
    ],
  };
}

export class LocalStorageAdapter {
  async loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedState();
        await this.saveState(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.ledgers) || parsed.ledgers.length === 0) {
        const seed = createSeedState();
        await this.saveState(seed);
        return seed;
      }
      return parsed;
    } catch {
      return createSeedState();
    }
  }

  async saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  async resetDemo() {
    const seed = createSeedState();
    await this.saveState(seed);
    return seed;
  }
}
