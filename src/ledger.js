/**
 * Splitmeow Core Ledger Engine (v2)
 * Supports both 1-on-1 friend ledgers and multi-member group ledgers,
 * integer-cents precision, settled/unsettled expense tracking, and
 * minimal-transfer debt simplification.
 */

export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', label: '美元 (USD)' },
  CNY: { code: 'CNY', symbol: '¥', label: '人民币 (CNY)' },
  EUR: { code: 'EUR', symbol: '€', label: '欧元 (EUR)' },
  GBP: { code: 'GBP', symbol: '£', label: '英镑 (GBP)' },
  JPY: { code: 'JPY', symbol: '¥', label: '日元 (JPY)' },
  CAD: { code: 'CAD', symbol: 'CA$', label: '加元 (CAD)' },
};

/**
 * Convert a decimal string or number (e.g. "12.50") to integer cents (1250).
 */
export function toCents(value, { allowZero = false } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = String(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const cents = Math.round(num * 100);
  if (allowZero ? cents < 0 : cents <= 0) return null;
  return cents;
}

/**
 * Format integer cents into a human-readable currency string.
 */
export function formatCents(cents, currencyCode = 'USD', { showSign = false } = {}) {
  const currency = CURRENCIES[currencyCode] || CURRENCIES.USD;
  const abs = Math.abs(Math.round(cents));
  const dollars = (abs / 100).toFixed(2);
  if (cents < 0) return `-${currency.symbol}${dollars}`;
  if (showSign && cents > 0) return `+${currency.symbol}${dollars}`;
  return `${currency.symbol}${dollars}`;
}

/**
 * Compute per-member splits in integer cents.
 * Modes:
 * - "equal": deterministic penny distribution
 * - "exact": exact cents map validated against totalCents
 * - "shares": integer-multiple proportional split using largest-remainder method
 * - "percent": percentage split validated to sum to exactly 100%
 * - "full": 1-on-1 preset where a single beneficiary bears 100% of totalCents
 */
export function computeSplits({
  totalCents,
  mode,
  participantIds,
  exactCentsMap = {},
  sharesMap = {},
  percentsMap = {},
  fullBearerId = null,
  currency = 'USD',
}) {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error('总金额必须是大于 0 的有效金额');
  }

  if (mode === 'full') {
    if (!fullBearerId) throw new Error('必须指定承担全额的成员');
    return { [fullBearerId]: totalCents };
  }

  const uniqueIds = [...new Set(participantIds || [])];
  if (uniqueIds.length === 0) {
    throw new Error('至少需要选择一位分摊成员');
  }

  const splits = {};

  if (mode === 'equal') {
    const count = uniqueIds.length;
    const base = Math.floor(totalCents / count);
    let remainder = totalCents - base * count;
    for (const id of uniqueIds) {
      splits[id] = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
    return splits;
  }

  if (mode === 'exact') {
    let sum = 0;
    for (const id of uniqueIds) {
      const val = exactCentsMap[id];
      if (!Number.isInteger(val) || val < 0) {
        throw new Error('指定金额必须是非负有效数字');
      }
      if (val > 0) {
        splits[id] = val;
        sum += val;
      }
    }
    if (sum !== totalCents) {
      throw new Error(
        `分摊金额合计 ${formatCents(sum, currency)} 与总金额 ${formatCents(totalCents, currency)} 不一致`
      );
    }
    if (Object.keys(splits).length === 0) {
      throw new Error('至少需要一位成员承担大于 0 的金额');
    }
    return splits;
  }

  if (mode === 'shares') {
    const weights = uniqueIds.map((id) => {
      const rawVal = sharesMap[id] ?? 0;
      const w = Number(rawVal);
      if (!Number.isInteger(w) || w < 0) {
        throw new Error('每人份额必须是非负整数');
      }
      return { id, weight: w };
    });
    const totalWeight = weights.reduce((acc, item) => acc + item.weight, 0);
    if (totalWeight <= 0) {
      throw new Error('总份数必须大于 0');
    }

    const raw = weights
      .filter((item) => item.weight > 0)
      .map((item) => {
        const exact = (totalCents * item.weight) / totalWeight;
        const floored = Math.floor(exact);
        return { id: item.id, floored, frac: exact - floored };
      });

    const remainder = totalCents - raw.reduce((acc, item) => acc + item.floored, 0);
    const ranked = [...raw].sort((a, b) => b.frac - a.frac);
    const bonusSet = new Set(ranked.slice(0, remainder).map((r) => r.id));

    for (const item of raw) {
      splits[item.id] = item.floored + (bonusSet.has(item.id) ? 1 : 0);
    }
    return splits;
  }

  if (mode === 'percent') {
    const entries = uniqueIds.map((id) => {
      const rawVal = percentsMap[id];
      const cleaned = rawVal === undefined || rawVal === null || rawVal === '' ? '0' : String(rawVal).trim();
      if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
        throw new Error('百分比必须是 0 到 100 之间的数字，最多保留两位小数');
      }
      const bps = Math.round(Number(cleaned) * 100);
      if (!Number.isInteger(bps) || bps < 0 || bps > 10000) {
        throw new Error('每人百分比必须在 0% 到 100% 之间');
      }
      return { id, bps };
    });

    const totalBps = entries.reduce((acc, item) => acc + item.bps, 0);
    if (totalBps !== 10000) {
      const pctText = (totalBps / 100).toFixed(totalBps % 100 === 0 ? 0 : 2);
      throw new Error(`百分比合计必须为 100%，当前合计为 ${pctText}%`);
    }

    const raw = entries
      .filter((item) => item.bps > 0)
      .map((item) => {
        const exact = (totalCents * item.bps) / 10000;
        const floored = Math.floor(exact);
        return { id: item.id, floored, frac: exact - floored };
      });

    const remainder = totalCents - raw.reduce((acc, item) => acc + item.floored, 0);
    const ranked = [...raw].sort((a, b) => b.frac - a.frac);
    const bonusSet = new Set(ranked.slice(0, remainder).map((r) => r.id));

    for (const item of raw) {
      splits[item.id] = item.floored + (bonusSet.has(item.id) ? 1 : 0);
    }
    return splits;
  }

  throw new Error(`不支持的分摊方式: ${mode}`);
}

/**
 * Calculate each member's net balance in integer cents for a ledger (group or 1-on-1).
 * Positive => owed money (creditor). Negative => owes money (debtor).
 * Uses double-entry truth: all active expenses + all active settlements.
 */
export function calculateNetBalances(members, expenses = [], settlements = []) {
  const balances = {};
  for (const member of members) {
    balances[member.id] = 0;
  }

  for (const exp of expenses) {
    if (exp.deletedAt) continue;
    if (!(exp.paidBy in balances)) balances[exp.paidBy] = 0;
    balances[exp.paidBy] += exp.amountCents;

    for (const [memberId, shareCents] of Object.entries(exp.splits || {})) {
      if (!(memberId in balances)) balances[memberId] = 0;
      balances[memberId] -= shareCents;
    }
  }

  for (const s of settlements) {
    if (s.deletedAt) continue;
    if (!(s.fromMemberId in balances)) balances[s.fromMemberId] = 0;
    if (!(s.toMemberId in balances)) balances[s.toMemberId] = 0;
    balances[s.fromMemberId] += s.amountCents;
    balances[s.toMemberId] -= s.amountCents;
  }

  return balances;
}

/**
 * Simplify balances into minimal-transfer settlement plan.
 */
export function simplifyDebts(balances) {
  const creditors = [];
  const debtors = [];

  for (const [memberId, net] of Object.entries(balances)) {
    if (net > 0) creditors.push({ id: memberId, amount: net });
    else if (net < 0) debtors.push({ id: memberId, amount: -net });
  }

  const transfers = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
    debtors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

    const creditor = creditors[0];
    const debtor = debtors[0];
    const settled = Math.min(creditor.amount, debtor.amount);

    if (settled > 0) {
      transfers.push({
        from: debtor.id,
        to: creditor.id,
        amountCents: settled,
      });
    }

    creditor.amount -= settled;
    debtor.amount -= settled;

    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Calculate a single user's personal net impact for a given expense.
 */
export function getUserExpenseDelta(expense, userId) {
  const paid = expense.paidBy === userId ? expense.amountCents : 0;
  const owed = expense.splits?.[userId] || 0;
  return paid - owed;
}

/**
 * Settle a single expense cleanly by generating the exact offsetting
 * settlement entries for every non-payer participant and marking the expense
 * settled. Returns the created settlement objects.
 */
export function settleSingleExpense(ledger, expenseId, nowIso = new Date().toISOString()) {
  const exp = ledger.expenses.find((e) => e.id === expenseId && !e.deletedAt);
  if (!exp) throw new Error('找不到该账单');
  if (exp.settledAt) return [];

  const created = [];
  let idx = 0;
  for (const [memberId, shareCents] of Object.entries(exp.splits || {})) {
    if (memberId === exp.paidBy || shareCents <= 0) continue;
    idx += 1;
    const stl = {
      id: `stl_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      fromMemberId: memberId,
      toMemberId: exp.paidBy,
      amountCents: shareCents,
      linkedExpenseId: exp.id,
      note: `结清单笔账单「${exp.title}」`,
      createdAt: nowIso,
      deletedAt: null,
    };
    ledger.settlements.push(stl);
    created.push(stl);
  }

  exp.settledAt = nowIso;
  exp.settledBySettlementIds = created.map((s) => s.id);
  return created;
}

/**
 * Revert a single-expense settlement cleanly without losing balance accuracy.
 */
export function unsettleSingleExpense(ledger, expenseId, nowIso = new Date().toISOString()) {
  const exp = ledger.expenses.find((e) => e.id === expenseId && !e.deletedAt);
  if (!exp || !exp.settledAt) return false;

  const linkedIds = new Set(exp.settledBySettlementIds || []);
  for (const stl of ledger.settlements) {
    if (!stl.deletedAt && (stl.linkedExpenseId === exp.id || linkedIds.has(stl.id))) {
      stl.deletedAt = nowIso;
    }
  }
  exp.settledAt = null;
  exp.settledBySettlementIds = [];
  return true;
}

/**
 * Record a general repayment settlement (full or partial).
 * If the entire ledger reaches 0 balance across all members after this
 * settlement, automatically marks all currently unsettled expenses as settled
 * (linked to this settlementId).
 */
export function recordLedgerSettlement(
  ledger,
  { fromMemberId, toMemberId, amountCents, note = '' },
  nowIso = new Date().toISOString()
) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error('结清金额必须大于 0');
  }
  if (fromMemberId === toMemberId) {
    throw new Error('付款人和收款人不能是同一人');
  }

  const stl = {
    id: `stl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fromMemberId,
    toMemberId,
    amountCents,
    linkedExpenseId: null,
    note,
    createdAt: nowIso,
    deletedAt: null,
  };
  ledger.settlements.push(stl);

  const postBalances = calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements);
  const allZero = Object.values(postBalances).every((v) => v === 0);
  const settledExpenseIds = [];

  if (allZero) {
    for (const exp of ledger.expenses) {
      if (!exp.deletedAt && !exp.settledAt) {
        exp.settledAt = nowIso;
        exp.settledBySettlementIds = [stl.id];
        settledExpenseIds.push(exp.id);
      }
    }
  }

  return { settlement: stl, allSettled: allZero, settledExpenseIds };
}

/**
 * Partition active expenses in a ledger into unsettled vs settled lists.
 */
export function partitionExpensesByStatus(expenses = []) {
  const active = expenses.filter((e) => !e.deletedAt);
  const unsettled = active
    .filter((e) => !e.settledAt)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const settled = active
    .filter((e) => Boolean(e.settledAt))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.settledAt || '').localeCompare(a.settledAt || ''));
  return { unsettled, settled, all: [...unsettled, ...settled] };
}

/**
 * Compute overall cross-ledger summary for a specific user (grouped by currency)
 * across all 1-on-1 direct ledgers and group ledgers.
 */
export function computeOverallSummary(ledgers, userId) {
  const byCurrency = {};
  for (const ledger of ledgers) {
    if (!ledger.members.some((m) => m.id === userId)) continue;
    const cur = ledger.currency || 'USD';
    if (!byCurrency[cur]) {
      byCurrency[cur] = { currency: cur, owedToYouCents: 0, youOweCents: 0, netCents: 0 };
    }
    const bal = calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements)[userId] || 0;
    if (bal > 0) byCurrency[cur].owedToYouCents += bal;
    else if (bal < 0) byCurrency[cur].youOweCents += -bal;
    byCurrency[cur].netCents += bal;
  }
  return Object.values(byCurrency);
}

/**
 * Export a ledger's active expenses (including Settled/Unsettled status) to UTF-8 BOM CSV.
 */
export function exportLedgerToCsv(ledger) {
  const memberMap = Object.fromEntries(ledger.members.map((m) => [m.id, m.name]));
  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };

  const headers = ['日期', '状态', '项目', '分类', '币种', '总金额', '付款人', '分摊方式', '分摊明细', '结清日期', '备注'];
  const rows = [headers.map(escapeCsv).join(',')];

  const activeExpenses = ledger.expenses
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date));

  for (const exp of activeExpenses) {
    const splitSummary = Object.entries(exp.splits)
      .map(([id, cents]) => `${memberMap[id] || id}:${(cents / 100).toFixed(2)}`)
      .join(' | ');
    rows.push(
      [
        exp.date,
        exp.settledAt ? '已结清' : '未结清',
        exp.title,
        exp.category,
        ledger.currency,
        (exp.amountCents / 100).toFixed(2),
        memberMap[exp.paidBy] || exp.paidBy,
        exp.splitMode,
        splitSummary,
        exp.settledAt ? exp.settledAt.slice(0, 10) : '',
        exp.notes || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  return '\uFEFF' + rows.join('\n');
}
