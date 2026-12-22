// Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const S = require('../js/stock.js');

const NOW = new Date(2026, 11, 22);
const day = (n) => S.addDays('2026-12-22', n);           // n days from "today"
const at = (n) => { const d = S.parseDay(day(n)); d.setHours(12); return d.toISOString(); };
const item = (o) => Object.assign({ id: 'x', name: 'Eggs', kind: 'wet', unit: 'egg', quantity: 12, status: 'in_stock',
  counted_on: day(0), purchased_on: day(-10), stored_location: 'fridge', expires_on: null }, o);
const ate = (n, used, o) => Object.assign({ item_id: 'x', action: 'ate', quantity_used: used, at: at(n) }, o);

test('decay: the date decides, the freshness word only fills in', () => {
  assert.equal(S.shelfState(item({ expires_on: day(-1) }), NOW), 'past');
  assert.equal(S.shelfState(item({ expires_on: day(3) }), NOW), 'soon');
  assert.equal(S.shelfState(item({ expires_on: day(4), freshness: 'use now' }), NOW), 'ok');
  assert.equal(S.shelfState(item({ freshness: 'use now' }), NOW), 'soon');
  assert.equal(S.shelfState(item({}), NOW), 'none');
});

test('decay: share of shelf life left', () => {
  assert.equal(S.lifeLeft(item({ expires_on: day(10) }), NOW), 50);
  assert.equal(S.lifeLeft(item({ expires_on: day(-2) }), NOW), 0);
  assert.equal(S.lifeLeft(item({}), NOW), null);
});

test('forecast with a rate set by hand: 60 a week ago, 5 a day', () => {
  const it = item({ quantity: 60, daily_rate: 5, counted_on: day(-7) });
  const f = S.forecast(it, null, NOW);
  assert.deepEqual([f.left, f.pct, f.lasts, f.source], [25, 42, 5, 'set']);
  assert.equal(S.holding(it, NOW), 25);
});

test('usage is learned from the ledger, over the time the food was held', () => {
  const it = item({ quantity: 6 });
  const u = S.usageIndex([it], [ate(-6, 2), ate(-3, 2), ate(-1, 1), ate(-1, 9, { action: 'tossed' }), ate(0, null, { action: 'kept' })], NOW);
  assert.equal(S.rateOf(it, u).perDay, 0.5);               // 5 used over 10 days
  assert.equal(S.forecast(it, u, NOW).lasts, 12);
  assert.equal(S.holding(it, NOW), 6);
});

test('usage: one busy day is spread over at least a week, and old events are ignored', () => {
  const it = item({ purchased_on: day(0) });
  assert.equal(S.rateOf(it, S.usageIndex([it], [ate(0, 7)], NOW)).perDay, 1);
  assert.equal(S.rateOf(it, S.usageIndex([it], [ate(-61, 7)], NOW)), null);
});

test('usage: units are never mixed', () => {
  const a = item({ unit: 'egg' }), b = item({ id: 'y', unit: 'box' });
  const u = S.usageIndex([a, b], [ate(-1, 5)], NOW);
  assert.ok(S.rateOf(a, u));
  assert.equal(S.rateOf(b, u), null);
});

test('usage: a line finished before amounts were logged counts its quantity', () => {
  const it = item({ status: 'eaten', quantity: 10 });
  assert.equal(S.rateOf(it, S.usageIndex([it], [ate(0, null)], NOW)).perDay, 1);
});

test('forecast says what is likely left over on the date', () => {
  const it = item({ quantity: 10, daily_rate: 1, expires_on: day(4) });
  assert.equal(S.forecast(it, null, NOW).spare, 6);
});

test('restock: ran out, low by rate, marked low; plenty and tossed stay off', () => {
  const items = [
    item({ id: 'a', name: 'Milk', status: 'eaten', quantity: 1, unit: 'gallon' }),
    item({ id: 'b', name: 'Eggs', quantity: 4, daily_rate: 2 }),
    item({ id: 'c', name: 'Rice', quantity: 1, notes: 'running low' }),
    item({ id: 'd', name: 'Oats', quantity: 60, daily_rate: 1 }),
    item({ id: 'e', name: 'Kale', status: 'tossed' }),
    item({ id: 'f', name: 'Whisk', kind: 'tool', quantity: 0 }),
    item({ id: 'g', name: 'Salt' })
  ];
  const r = S.restock(items, [{ item_id: 'a', action: 'ate', quantity_used: 1, at: at(-1) }], NOW);
  assert.deepEqual(r.map((x) => [x.name, x.why]), [['Milk', 'ran out'], ['Rice', 'running low'], ['Eggs', 'about 2 days left']]);
  assert.equal(r[2].quantity, 28);                          // two weeks at 2 a day
});

test('restock: a second line of the same food counts; a line past its date does not', () => {
  const a = item({ quantity: 4, daily_rate: 1 }), b = item({ id: 'y', quantity: 20, daily_rate: 1, expires_on: day(20) });
  assert.equal(S.restock([a, b], [], NOW).length, 0);
  assert.equal(S.restock([a, Object.assign({}, b, { expires_on: day(-1) })], [], NOW)[0].why, 'about 4 days left');
});

test('usage report covers the days asked for', () => {
  const it = item({});
  const r = S.usageReport([it], [ate(-2, 6), ate(-1, 2, { action: 'tossed' }), ate(-40, 50)], NOW, 30);
  assert.deepEqual([r[0].used, r[0].tossed, r[0].tossedLines], [6, 2, 1]);
});
