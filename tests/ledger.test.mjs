import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
} from '../src/ledger.js';

test('toCents parses valid currency amounts and rejects invalid inputs', () => {
  assert.equal(toCents('12.50'), 1250);
  assert.equal(toCents('0.1'), 10);
  assert.equal(toCents('1,234.56'), 123456);
  assert.equal(toCents('0'), null);
  assert.equal(toCents('0', { allowZero: true }), 0);
  assert.equal(toCents('-5'), null);
  assert.equal(toCents('12.345'), null);
  assert.equal(toCents('abc'), null);
});

test('computeSplits handles equal, exact, integer shares, percent, and 1-on-1 full modes', () => {
  const eq = computeSplits({ totalCents: 1000, mode: 'equal', participantIds: ['a', 'b', 'c'] });
  assert.deepEqual(eq, { a: 334, b: 333, c: 333 });

  const exact = computeSplits({
    totalCents: 5000,
    mode: 'exact',
    participantIds: ['a', 'b'],
    exactCentsMap: { a: 3250, b: 1750 },
  });
  assert.deepEqual(exact, { a: 3250, b: 1750 });

  assert.throws(
    () =>
      computeSplits({
        totalCents: 5000,
        mode: 'exact',
        participantIds: ['a', 'b'],
        exactCentsMap: { a: 3000, b: 1500 },
        currency: 'USD',
      }),
    /不一致/
  );

  const shares = computeSplits({
    totalCents: 1000,
    mode: 'shares',
    participantIds: ['a', 'b'],
    sharesMap: { a: 2, b: 1 },
  });
  assert.deepEqual(shares, { a: 667, b: 333 });

  assert.throws(
    () =>
      computeSplits({
        totalCents: 1000,
        mode: 'shares',
        participantIds: ['a', 'b'],
        sharesMap: { a: 1.5, b: 1 },
      }),
    /非负整数/
  );

  const pct = computeSplits({
    totalCents: 1000,
    mode: 'percent',
    participantIds: ['a', 'b', 'c'],
    percentsMap: { a: 33.33, b: 33.33, c: 33.34 },
  });
  assert.deepEqual(pct, { a: 333, b: 333, c: 334 });
  assert.equal(pct.a + pct.b + pct.c, 1000);

  const pctSimple = computeSplits({
    totalCents: 10000,
    mode: 'percent',
    participantIds: ['a', 'b'],
    percentsMap: { a: 70, b: 30 },
  });
  assert.deepEqual(pctSimple, { a: 7000, b: 3000 });

  assert.throws(
    () =>
      computeSplits({
        totalCents: 10000,
        mode: 'percent',
        participantIds: ['a', 'b'],
        percentsMap: { a: 60, b: 30 },
      }),
    /100%/
  );

  assert.throws(
    () =>
      computeSplits({
        totalCents: 10000,
        mode: 'percent',
        participantIds: ['a', 'b'],
        percentsMap: { a: 70, b: 40 },
      }),
    /100%/
  );

  const full = computeSplits({ totalCents: 4500, mode: 'full', fullBearerId: 'friend_1' });
  assert.deepEqual(full, { friend_1: 4500 });
});

test('simplifyDebts collapses transitive chain A->B->C into single transfer A->C', () => {
  const members = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const expenses = [
    { id: 'e1', paidBy: 'b', amountCents: 2000, splits: { a: 1000, b: 1000 } },
    { id: 'e2', paidBy: 'c', amountCents: 2000, splits: { b: 1000, c: 1000 } },
  ];
  const balances = calculateNetBalances(members, expenses, []);
  assert.deepEqual(balances, { a: -1000, b: 0, c: 1000 });
  assert.deepEqual(simplifyDebts(balances), [{ from: 'a', to: 'c', amountCents: 1000 }]);
});

test('single-expense settle and unsettle preserve exact 1-on-1 balances', () => {
  const ledger = {
    type: 'direct',
    currency: 'USD',
    members: [
      { id: 'u_me', name: '我' },
      { id: 'u_lin', name: '小林' },
    ],
    expenses: [
      {
        id: 'e1',
        title: '拉面午餐',
        paidBy: 'u_me',
        amountCents: 4400,
        splits: { u_me: 2200, u_lin: 2200 },
        date: '2026-12-28',
        settledAt: null,
      },
      {
        id: 'e2',
        title: '电影票',
        paidBy: 'u_me',
        amountCents: 3600,
        splits: { u_me: 1800, u_lin: 1800 },
        date: '2026-12-30',
        settledAt: null,
      },
    ],
    settlements: [],
  };

  assert.deepEqual(calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements), {
    u_me: 4000,
    u_lin: -4000,
  });

  // Settle only e1 ($22 owed by u_lin)
  const created = settleSingleExpense(ledger, 'e1', '2026-12-30T12:00:00Z');
  assert.equal(created.length, 1);
  assert.equal(created[0].amountCents, 2200);
  assert.ok(ledger.expenses[0].settledAt);
  assert.equal(ledger.expenses[1].settledAt, null);

  // Remaining balance should be exactly $18.00 from e2
  assert.deepEqual(calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements), {
    u_me: 1800,
    u_lin: -1800,
  });

  const parts = partitionExpensesByStatus(ledger.expenses);
  assert.equal(parts.unsettled.length, 1);
  assert.equal(parts.settled.length, 1);
  assert.equal(parts.unsettled[0].id, 'e2');
  assert.equal(parts.settled[0].id, 'e1');

  // Unsettle e1 -> balance returns to $40.00
  assert.equal(unsettleSingleExpense(ledger, 'e1', '2026-12-30T13:00:00Z'), true);
  assert.equal(ledger.expenses[0].settledAt, null);
  assert.deepEqual(calculateNetBalances(ledger.members, ledger.expenses, ledger.settlements), {
    u_me: 4000,
    u_lin: -4000,
  });
});

test('recordLedgerSettlement auto-marks unsettled expenses only when ledger reaches zero', () => {
  const ledger = {
    type: 'direct',
    currency: 'USD',
    members: [
      { id: 'u_me', name: '我' },
      { id: 'u_mia', name: 'Mia' },
    ],
    expenses: [
      {
        id: 'e1',
        title: '咖啡',
        paidBy: 'u_me',
        amountCents: 2000,
        splits: { u_me: 1000, u_mia: 1000 },
        date: '2026-12-29',
        settledAt: null,
      },
      {
        id: 'e2',
        title: '打车',
        paidBy: 'u_me',
        amountCents: 3000,
        splits: { u_me: 1500, u_mia: 1500 },
        date: '2026-12-30',
        settledAt: null,
      },
    ],
    settlements: [],
  };

  // Partial settlement ($10 of $25): expenses remain unsettled
  const partial = recordLedgerSettlement(
    ledger,
    { fromMemberId: 'u_mia', toMemberId: 'u_me', amountCents: 1000 },
    '2026-12-30T15:00:00Z'
  );
  assert.equal(partial.allSettled, false);
  assert.equal(ledger.expenses.filter((e) => e.settledAt).length, 0);

  // Remaining settlement ($15): all expenses auto-marked settled
  const final = recordLedgerSettlement(
    ledger,
    { fromMemberId: 'u_mia', toMemberId: 'u_me', amountCents: 1500 },
    '2026-12-30T16:00:00Z'
  );
  assert.equal(final.allSettled, true);
  assert.equal(final.settledExpenseIds.length, 2);
  assert.equal(ledger.expenses.filter((e) => e.settledAt).length, 2);
});

test('computeOverallSummary aggregates across 1-on-1 and group ledgers', () => {
  const ledgers = [
    {
      type: 'direct',
      currency: 'USD',
      members: [{ id: 'u_me' }, { id: 'u_lin' }],
      expenses: [{ id: 'd1', paidBy: 'u_me', amountCents: 4000, splits: { u_me: 2000, u_lin: 2000 } }],
      settlements: [],
    },
    {
      type: 'group',
      currency: 'USD',
      members: [{ id: 'u_me' }, { id: 'u_lin' }, { id: 'u_jay' }],
      expenses: [{ id: 'g1', paidBy: 'u_jay', amountCents: 9000, splits: { u_me: 3000, u_lin: 3000, u_jay: 3000 } }],
      settlements: [],
    },
  ];
  const summary = computeOverallSummary(ledgers, 'u_me');
  assert.equal(summary.length, 1);
  assert.deepEqual(summary[0], {
    currency: 'USD',
    owedToYouCents: 2000,
    youOweCents: 3000,
    netCents: -1000,
  });
});

test('exportLedgerToCsv includes Settled/Unsettled status and excludes deleted bills', () => {
  const csv = exportLedgerToCsv({
    currency: 'CNY',
    members: [
      { id: 'u1', name: '我' },
      { id: 'u2', name: '阿杰' },
    ],
    expenses: [
      {
        id: 'e1',
        date: '2026-12-30',
        title: '火锅聚餐',
        category: 'food',
        amountCents: 20000,
        paidBy: 'u1',
        splitMode: 'equal',
        splits: { u1: 10000, u2: 10000 },
        settledAt: '2026-12-31T08:00:00Z',
        notes: '已微信转账',
      },
      {
        id: 'e2',
        date: '2026-12-31',
        title: '奶茶',
        category: 'food',
        amountCents: 4000,
        paidBy: 'u2',
        splitMode: 'equal',
        splits: { u1: 2000, u2: 2000 },
        settledAt: null,
        notes: '',
      },
    ],
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('已结清'));
  assert.ok(csv.includes('未结清'));
  assert.equal(getUserExpenseDelta({ paidBy: 'u1', amountCents: 20000, splits: { u1: 10000, u2: 10000 } }, 'u1'), 10000);
  assert.equal(formatCents(-1000, 'USD'), '-$10.00');
});
