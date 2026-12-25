// Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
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

// ---- supplies ----
test('supplies are used up and restocked, but are never ingredients', () => {
  const kinds = ['wet', 'dry', 'supply', 'tool', 'space'].map((kind) => item({ kind }));
  assert.deepEqual(kinds.map(S.isConsumable), [true, true, true, false, false]);
  assert.deepEqual(kinds.map(S.isFood), [true, true, false, false, false]);
});

test('restock: supplies ran out, run low by rate or are marked low; kept things stay off', () => {
  const items = [
    item({ id: 'a', name: 'Soap', kind: 'supply', status: 'used_up', quantity: 0, unit: 'bottle', updated_at: at(-2) }),
    item({ id: 'b', name: 'Paper roll', kind: 'supply', quantity: 2, unit: 'roll', daily_rate: 1 }),
    item({ id: 'c', name: 'Foil', kind: 'supply', quantity: 1, notes: 'running low' }),
    item({ id: 'd', name: 'Hammer', kind: 'tool', status: 'used_up', quantity: 0, updated_at: at(-2) })
  ];
  assert.deepEqual(S.restock(items, [], NOW).map((x) => x.name), ['Soap', 'Foil', 'Paper roll']);
});

// ---- decay curves ----
test('decay curves: linear is the default, quadratic holds up and then drops', () => {
  const line = (share, curve) => S.lifeLeft(item({ purchased_on: day(-share), expires_on: day(20 - share), decay_curve: curve }), NOW);
  assert.deepEqual([0, 5, 10, 15, 20].map((n) => line(n)), [100, 75, 50, 25, 0]);
  assert.deepEqual([0, 5, 10, 15, 20].map((n) => line(n, 'linear')), [100, 75, 50, 25, 0]);
  assert.deepEqual([0, 5, 10, 15, 20].map((n) => line(n, 'quadratic')), [100, 94, 75, 44, 0]);
  assert.equal(line(25, 'quadratic'), 0);                                   // past its date
  assert.equal(line(-5, 'quadratic'), 100);                                 // before it came in
});

// ---- "still here?" ----
test('still here: asked when the date has passed, and not for 7 days after a yes', () => {
  const past = (o) => S.askAbout(item(Object.assign({ expires_on: day(-2), counted_on: day(-10) }, o)), null, NOW);
  assert.deepEqual(past(), { why: 'past', days: 2 });
  assert.equal(past({ expires_on: day(0) }), null);                         // today is not past
  assert.equal(past({ reviewed_on: day(-6) }), null);
  assert.equal(past({ reviewed_on: day(-7) }).why, 'past');
  assert.equal(past({ counted_on: day(-1) }), null);                        // counted after the date: seen
  assert.equal(past({ counted_on: day(-3) }).why, 'past');                  // counted before the date passed
});

test('still here: asked when the use rate says none is left', () => {
  const it = item({ quantity: 6, counted_on: day(-6), daily_rate: 1 });
  assert.deepEqual(S.askAbout(it, null, NOW), { why: 'gone', days: 6 });
  assert.equal(S.askAbout(Object.assign({}, it, { quantity: 7 }), null, NOW), null);
  const learned = item({ quantity: 2, counted_on: day(-20), purchased_on: day(-20) });
  const usage = S.usageIndex([learned], [ate(-10, 5)], NOW);
  assert.equal(S.askAbout(learned, usage, NOW).why, 'gone');
  assert.equal(S.askAbout(learned, null, NOW), null);
});

test('still here: asked after 90 days without a date, 365 for kept things', () => {
  const old = (n, o) => item(Object.assign({ counted_on: day(-n), purchased_on: day(-n) }, o));
  const why = (it) => (S.askAbout(it, null, NOW) || {}).why;
  assert.equal(why(old(89)), undefined);
  assert.equal(why(old(90)), 'stale');
  assert.equal(why(old(90, { kind: 'supply' })), 'stale');
  assert.equal(why(old(90, { expires_on: day(30) })), undefined);           // it has a date: wait for it
  assert.equal(why(old(364, { kind: 'tool' })), undefined);
  assert.equal(why(old(365, { kind: 'tool' })), 'stale');
  assert.equal(why(old(200, { reviewed_on: day(-30) })), undefined);        // confirmed since
});

test('still here: never about what is not in stock, counted as none, or a space', () => {
  const gone = { expires_on: day(-5), counted_on: day(-200), purchased_on: day(-200) };
  for (const o of [{ status: 'used_up' }, { status: 'tossed' }, { quantity: 0 }, { kind: 'space' }]) {
    assert.equal(S.askAbout(item(Object.assign({}, gone, o)), null, NOW), null);
  }
});

// ---- the picture ----
const draw = (o, usage) => S.drawState(item(Object.assign({ unit: '', quantity: 1 }, o)), usage, NOW);
const shape = (d) => [d.single, d.whole, d.part, d.level, d.ghost];

test('picture: a line with none of the new fields still gives one', () => {
  const old = { id: 'o', name: 'Old line', kind: 'dry', quantity: 3, unit: 'can', status: 'in_stock' };
  const d = S.drawState(old, null, NOW);
  assert.deepEqual(shape(d), [false, 3, 0, null, 0]);
  assert.deepEqual([d.count, d.keep, d.counted, d.out, d.low, d.check, d.ask, d.days, d.soon, d.past],
    [3, null, true, false, false, false, null, null, false, false]);
  const bare = S.drawState({ id: 'p', name: 'Placeholder', status: 'in_stock' }, null, NOW);
  assert.deepEqual(shape(bare), [true, 1, 0, null, 0]);
  assert.deepEqual([bare.count, bare.counted, bare.out, bare.low, bare.check, bare.ask], [null, false, false, false, true, null]);
});

test('picture: whole ones, a part, and outlines up to the number to keep', () => {
  assert.deepEqual(shape(draw({ quantity: 1.5, keep_quantity: 2 })), [false, 1, 0.5, null, 0]);
  assert.deepEqual(shape(draw({ quantity: 7, keep_quantity: 12 })), [false, 7, 0, null, 5]);
  assert.deepEqual(shape(draw({ quantity: 2.25, keep_quantity: 4 })), [false, 2, 0.25, null, 1]);
  assert.deepEqual(shape(draw({ quantity: 0.4 })), [true, 0, 0.4, 0.4, 0]);
  assert.deepEqual(shape(draw({ quantity: 1 })), [true, 1, 0, 1, 0]);
  assert.deepEqual(shape(draw({ quantity: 1, kind: 'tool' })), [false, 1, 0, null, 0]);   // "how many", not "how full"
});

test('picture: a thing that ran out keeps its outline', () => {
  for (const o of [{ quantity: 0 }, { status: 'used_up', quantity: 4 }, { status: 'eaten', quantity: null }]) {
    const d = draw(o);
    assert.deepEqual([d.out, d.whole, d.part, d.ghost, d.low, d.check, d.count], [true, 0, 0, 1, false, false, 0]);
  }
  assert.equal(draw({ quantity: 0, keep_quantity: 6 }).ghost, 6);
});

test('picture: weights and volumes are one container, its level known only against a full one', () => {
  for (const unit of ['oz', 'fl oz', 'fl. oz.', 'lb', 'lbs', 'g', 'kg', 'ml', 'L', 'litres', 'gallon']) assert.ok(S.isMeasure(unit), unit);
  for (const unit of ['', 'bag', 'bottle', 'egg', 'loaf', 'cup', 'oz jar', 'clove']) assert.ok(!S.isMeasure(unit), unit);
  assert.deepEqual(shape(draw({ unit: 'lb', quantity: 3.5, full_quantity: 5 })), [true, 0, 0.7, 0.7, 0]);
  assert.deepEqual(shape(draw({ unit: 'lb', quantity: 8, full_quantity: 5 })), [true, 1, 0, 1, 0]);
  const unknown = draw({ unit: 'lb', quantity: 3 });
  assert.deepEqual(shape(unknown), [true, 1, 0, null, 0]);
  assert.deepEqual([unknown.count, unknown.counted, unknown.low, unknown.check], [3, true, false, false]);
  assert.equal(draw({ unit: 'lb', quantity: 1, full_quantity: 5 }).low, true);
  assert.equal(draw({ unit: 'lb', quantity: 1, keep_quantity: 3 }).low, true);
  assert.equal(draw({ unit: 'lb', quantity: 2, keep_quantity: 3 }).low, false);
  assert.equal(draw({ unit: 'oz', quantity: 0 }).ghost, 1);
});

test('picture: low is a quarter of a single one, or a third of the number to keep', () => {
  const low = (o) => draw(o).low;
  assert.deepEqual([0.25, 0.3].map((quantity) => low({ quantity })), [true, false]);
  assert.deepEqual([4, 5].map((quantity) => low({ quantity, keep_quantity: 12 })), [true, false]);
  assert.deepEqual([0.25, 0.3].map((quantity) => low({ quantity, keep_quantity: 1 })), [true, false]);
  assert.equal(low({ quantity: 1 }), false);
  assert.equal(low({ quantity: 3, notes: 'running low' }), true);
  assert.equal(low({ quantity: 0.1, kind: 'tool' }), false);
  assert.equal(low({ quantity: 0.25, daily_rate: 0.01 }), true);             // a quarter is not rounded up
});

test('picture: the days tag and the check mark', () => {
  assert.equal(draw({ expires_on: day(3) }).days, 3);
  assert.equal(draw({ expires_on: day(4) }).days, null);
  const past = draw({ expires_on: day(-1), counted_on: day(-5) });
  assert.deepEqual([past.days, past.soon, past.past, past.ask, past.check], [-1, true, true, 'past', true]);
  const word = draw({ freshness: 'use now' });
  assert.deepEqual([word.days, word.soon, word.past], [null, true, false]);
  const out = draw({ quantity: 0, expires_on: day(-1) });
  assert.deepEqual([out.days, out.soon, out.past, out.check], [null, false, false, false]);
});

// ---- places ----
const PLACES = S.STARTING_PLACES;
const place = (name) => PLACES.find((p) => p.name === name);

test('the starting places are the same rows in both SQL files', () => {
  assert.equal(PLACES.length, 11);
  for (const file of ['shelves.sql', 'schema.sql']) {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', file), 'utf8');
    const rows = [...sql.matchAll(/\('(5e1f[0-9a-f-]+)', '([^']+)',\s+'(\w+)',\s+'(\[[^\]]*\])', (\d+)\)/g)]
      .map((m) => ({ id: m[1], name: m[2], type: m[3], shelves: JSON.parse(m[4]), sort: +m[5] }));
    assert.deepEqual(rows, PLACES, file);
  }
  assert.ok(PLACES.every((p) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.id)));
});

test('a line with no place shows in the default one for its stored_location', () => {
  const where = (o) => (S.storageOf(item(o), PLACES) || {}).name;
  assert.equal(where({ stored_location: 'fridge' }), 'Fridge');
  assert.equal(where({ stored_location: 'freezer' }), 'Freezer');
  assert.equal(where({ stored_location: 'pantry' }), 'Pantry');
  assert.equal(where({ stored_location: 'kitchen' }), undefined);            // Unsorted
  assert.equal(where({ stored_location: 'hall cupboard' }), undefined);
  assert.equal(where({ stored_location: 'other', storage_id: place('Attic').id }), 'Attic');
  assert.equal(where({ stored_location: 'pantry', storage_id: 'a place since removed' }), 'Pantry');
});

// ---- moving ----
const GUESS = 'Expiry from the food list: keeps about 7 days in the fridge (?).';
const to = (name, shelf, position) => ({ place: name ? place(name) : null, shelf: shelf || 0, position: position || 0 });
const apply = (items, result) => items.map((it) => {
  const c = result.changes.find((x) => x.id === it.id);
  return c ? Object.assign({}, it, c.set) : it;
});
const move = (items, id, where) => S.moveLine(items.find((i) => i.id === id), where, items, PLACES, NOW);

test('move: a plain move changes the place only, and undo puts it back', () => {
  const items = [item({ kind: 'supply', stored_location: 'pantry' })];
  const r = move(items, 'x', to('Supply closet', 2, 3));
  assert.deepEqual([r.ok, r.into, r.changes.length], [true, null, 1]);
  assert.deepEqual(r.changes[0].set, { storage_id: place('Supply closet').id, shelf: 2, position: 3, stored_location: 'other' });
  assert.deepEqual(r.changes[0].was, { storage_id: null, shelf: 0, position: 0, stored_location: 'pantry' });
  assert.equal(items[0].stored_location, 'pantry');                         // nothing is altered by asking
  assert.equal(move([item({ stored_location: 'kitchen' })], 'x', to('Tool shelf')).changes[0].set.stored_location, 'kitchen');
});

test('move: into the freezer a guessed date is dropped, a typed one stays', () => {
  const guessed = item({ purchased_on: day(-2), stamped_on: day(-2), fridge_days: 7, expires_on: day(5), notes: 'Open. ' + GUESS });
  const set = move([guessed], 'x', to('Freezer')).changes[0].set;
  assert.deepEqual([set.expires_on, set.notes, set.stored_location], [null, 'Open.', 'freezer']);
  for (const typed of [{ notes: '' }, { expires_on: day(9) }]) {            // no note, or the date was changed
    const kept = move([Object.assign({}, guessed, typed)], 'x', to('Freezer')).changes[0].set;
    assert.ok(!('expires_on' in kept));
  }
  assert.ok(!('expires_on' in move([guessed], 'x', to('Pantry')).changes[0].set));
});

test('move: onto the same name, date and place adds to that line, and usage and Restock do not change', () => {
  const items = [
    item({ id: 'a', quantity: 1, shelf: 1 }),                                             // in the default place
    item({ id: 'b', name: 'eggs ', quantity: 2, stored_location: 'pantry', storage_id: place('Pantry').id })
  ];
  const checks = [ate(-5, 2, { item_id: 'a' }), ate(-2, 3, { item_id: 'b' })];
  const r = move(items, 'b', to('Fridge', 3));
  assert.deepEqual([r.ok, r.into, r.changes.map((c) => c.id)], [true, 'a', ['b', 'a']]);
  const after = apply(items, r);
  assert.deepEqual([after[0].quantity, after[0].shelf, after[1].quantity, after[1].status, after[1].storage_id],
    [3, 1, 0, 'used_up', place('Fridge').id]);
  assert.deepEqual(S.usageReport(after, checks, NOW), S.usageReport(items, checks, NOW));
  assert.deepEqual(S.usageIndex(after, checks, NOW).eggs.units, S.usageIndex(items, checks, NOW).eggs.units);
  assert.equal(S.restock(items, checks, NOW)[0].why, 'about 6 days left');
  assert.deepEqual(S.restock(after, checks, NOW), S.restock(items, checks, NOW));
  const undone = after.map((it, i) => Object.assign({}, it, r.changes.find((c) => c.id === it.id).was));
  assert.deepEqual(undone.map((i) => [i.quantity, i.status]), [[1, 'in_stock'], [2, 'in_stock']]);
});

test('move: lines counted days ago, either one the older, leave Restock as it was', () => {
  for (const [first, second] of [[-4, -4], [-6, -2], [-2, -6]]) {
    const items = [item({ id: 'a', quantity: 2, counted_on: day(first) }),
      item({ id: 'b', quantity: 3, counted_on: day(second), stored_location: 'pantry' })];
    const checks = [ate(-5, 5, { item_id: 'a' })];
    const before = S.restock(items, checks, NOW);
    assert.equal(before.length, 1);
    assert.deepEqual(S.restock(apply(items, move(items, 'b', to('Fridge'))), checks, NOW), before, `${first}, ${second}`);
  }
});

test('restock: several lines of one thing are used up at one rate, not one rate each', () => {
  const line = (id, quantity, o) => item(Object.assign({ id, quantity, counted_on: day(-4) }, o));
  assert.equal(S.restock([line('a', 10, { daily_rate: 1 }), line('b', 10, { daily_rate: 1 })], [], NOW).length, 0);   // 16 days
  assert.equal(S.restock([line('a', 4, { daily_rate: 2 }), line('b', 3)], [], NOW)[0].why, 'about out');          // one line without a rate
});

test('move: another date is another line; the freezer drop happens before the match', () => {
  const frozen = item({ id: 'f', quantity: 1, stored_location: 'freezer' });
  const fresh = item({ id: 'g', quantity: 2, purchased_on: day(0), fridge_days: 7, expires_on: day(7), notes: GUESS });
  assert.equal(move([frozen, fresh], 'g', to('Freezer')).into, 'f');
  assert.equal(move([frozen, Object.assign({}, fresh, { notes: '' })], 'g', to('Freezer')).into, null);
});

test('move: different units, or one uncounted, are refused', () => {
  const line = (id, quantity, unit, where) => item({ id, quantity, unit, stored_location: where || 'pantry' });
  const onto = (a, b) => move([a, b], 'b', to('Pantry'));
  assert.deepEqual(onto(line('a', 1, 'bag'), line('b', 2, 'lb', 'fridge')), { ok: false, why: 'unit', into: 'a', changes: [] });
  assert.equal(onto(line('a', 1, 'bag'), line('b', null, '', 'fridge')).why, 'count');
  assert.equal(onto(line('a', null, 'bag'), line('b', 2, 'bag', 'fridge')).why, 'count');
  assert.equal(onto(line('a', 1, 'bag'), line('b', 2, 'Bags', 'fridge')).changes[1].set.quantity, 3);
  assert.equal(onto(line('a', 2, 'box'), line('b', 1, 'boxes', 'fridge')).changes[1].set.quantity, 3);
  assert.equal(onto(line('a', null, ''), line('b', null, '', 'fridge')).ok, true);
});

test('move: an empty line joins in any unit, and the other amount stands', () => {
  const full = item({ id: 'a', quantity: 2, unit: 'lb', full_quantity: 5, stored_location: 'pantry' });
  const empty = item({ id: 'b', quantity: 0, unit: 'bag' });
  const onEmpty = apply([full, empty], move([full, empty], 'a', to('Fridge')))[1];
  assert.deepEqual([onEmpty.quantity, onEmpty.unit, onEmpty.full_quantity, onEmpty.keep_quantity], [2, 'lb', 5, null]);
  const onFull = apply([full, empty], move([full, empty], 'b', to('Pantry')))[0];
  assert.deepEqual([onFull.quantity, onFull.unit, onFull.full_quantity], [2, 'lb', 5]);
});

test('move: a hand-set rate keeps counting, and the total does not change', () => {
  const timed = item({ id: 'a', quantity: 30, daily_rate: 2, counted_on: day(-5) });             // 20 left
  const more = item({ id: 'b', quantity: 5, stored_location: 'pantry' });
  const onTimed = apply([timed, more], move([timed, more], 'b', to('Fridge')));
  assert.equal(S.holding(onTimed[0], NOW), 25);
  const onPlain = apply([timed, more], move([timed, more], 'a', to('Pantry')));
  assert.deepEqual([S.holding(onPlain[1], NOW), onPlain[1].daily_rate, onPlain[1].counted_on], [25, 2, day(0)]);
  const spent = Object.assign({}, timed, { quantity: 4 });                                      // nothing left
  assert.equal(S.holding(apply([spent, more], move([spent, more], 'b', to('Fridge')))[0], NOW), 5);
});

test('move: "running low" stays only if both lines were', () => {
  const line = (id, notes, quantity, where) => item({ id, notes, quantity: quantity == null ? 1 : quantity, stored_location: where || 'pantry' });
  const merged = (a, b) => apply([a, b], move([a, b], 'b', to('Pantry')))[0];
  assert.equal(merged(line('a', 'running low'), line('b', '', 1, 'fridge')).notes, '');
  assert.equal(merged(line('a', 'running low'), line('b', 'running low', 1, 'fridge')).notes, 'running low');
  assert.equal(merged(line('a', '', 0), line('b', 'running low', 1, 'fridge')).notes, 'running low');
});

// ---- the number to keep, on Restock ----
const want = (items) => S.restock(items, [], NOW).map((x) => [x.name, x.why, x.quantity, x.unit]);
const roll = (quantity, o) => item(Object.assign({ name: 'Paper roll', kind: 'supply', unit: 'roll', quantity, keep_quantity: 12 }, o));

test('restock: low against the number to keep, up to that number', () => {
  assert.deepEqual(want([roll(4)]), [['Paper roll', 'running low', 8, 'roll']]);
  assert.deepEqual(want([roll(5)]), []);
  assert.deepEqual(want([roll(0)]), [['Paper roll', 'running low', 12, 'roll']]);       // counted as none, still on the shelf
  assert.deepEqual(want([roll(0.5, { keep_quantity: 4 })])[0].slice(2), [4, 'roll']);   // whole things are bought
  assert.deepEqual(want([roll(0.2, { keep_quantity: 1 })])[0].slice(2), [1, 'roll']);
  assert.deepEqual(want([roll(0.3, { keep_quantity: 1 })]), []);
  assert.deepEqual(want([roll(1.5, { unit: 'lb', keep_quantity: 6 })])[0].slice(2), [4.5, 'lb']);
  assert.deepEqual(want([roll(1, { kind: 'tool' })]), []);
});

test('restock: agrees with the shelf about what is low or out', () => {
  for (const [quantity, keep_quantity] of [[0, 6], [2, 6], [3, 6], [0.25, 1], [0.5, 1], [4, 12], [5, 12]]) {
    const it = roll(quantity, { keep_quantity }), d = S.drawState(it, null, NOW);
    assert.equal(want([it]).length === 1, d.low || d.out, `${quantity} of ${keep_quantity}`);
  }
});

test('restock: the number to keep is met by all lines of the name and unit together, past dates aside', () => {
  const two = (b) => [roll(2), roll(3, Object.assign({ id: 'y', keep_quantity: null }, b))];
  assert.deepEqual(want(two()), []);                                                    // 5 of 12
  assert.deepEqual(want(two({ quantity: 2 })), [['Paper roll', 'running low', 8, 'roll']]);
  assert.deepEqual(want(two({ expires_on: day(-1) })), [['Paper roll', 'running low', 10, 'roll']]);
  assert.deepEqual(want([roll(9, { expires_on: day(-1) })]), [['Paper roll', 'about out', 12, 'roll']]);
  assert.deepEqual(want(two({ quantity: null })), []);                                  // not counted: no guess
});

test('restock: a number to keep holds after it ran out, was tossed or was finished long ago', () => {
  for (const o of [{ status: 'used_up' }, { status: 'tossed' }, { status: 'eaten', updated_at: at(-200) }]) {
    assert.deepEqual(want([roll(0, Object.assign({ updated_at: at(-1) }, o))]), [['Paper roll', 'ran out', 12, 'roll']]);
  }
  // Only the last line speaks: a number on a line long since replaced does not.
  assert.deepEqual(want([roll(0, { status: 'used_up', updated_at: at(-200) }),
    roll(0, { id: 'y', unit: 'pack', keep_quantity: null, status: 'tossed', updated_at: at(-100) })]), []);
});

test('restock: one entry per name, and the rate keeps its reason', () => {
  const r = want([roll(3, { daily_rate: 1 })]);
  assert.deepEqual(r, [['Paper roll', 'about 3 days left', 9, 'roll']]);
  assert.equal(want([roll(1, { notes: 'running low' }), roll(0, { id: 'y', unit: 'pack', keep_quantity: 2 })]).length, 1);
});

test('move: Restock is the same before and after, with numbers to keep', () => {
  const cases = [
    [{ quantity: 1, keep_quantity: 6 }, { quantity: 1, keep_quantity: null }],
    [{ quantity: 1, keep_quantity: 3 }, { quantity: 1, keep_quantity: 12 }],            // the larger stands
    [{ quantity: 1, keep_quantity: null }, { quantity: 1, keep_quantity: 9 }],
    [{ quantity: 0, keep_quantity: 6 }, { quantity: 2, keep_quantity: null }],
    [{ quantity: 2, keep_quantity: null }, { quantity: 0, keep_quantity: 6 }],
    [{ quantity: 2, keep_quantity: 6 }, { quantity: 0, unit: 'pack', keep_quantity: null }],
    [{ quantity: 1, keep_quantity: 6 }, { quantity: 1, unit: 'rolls', keep_quantity: null }],
    [{ quantity: 3, keep_quantity: 12, daily_rate: 1, counted_on: day(-1) }, { quantity: 1, keep_quantity: null }],
    [{ quantity: 1, keep_quantity: null, notes: 'running low' }, { quantity: 2, keep_quantity: null, notes: 'running low' }]
  ];
  for (const [a, b] of cases) {
    const items = [roll(0, a), roll(0, Object.assign({ id: 'y', stored_location: 'pantry' }, b))];
    for (const [id, where] of [['y', 'Fridge'], ['x', 'Pantry']]) {
      const r = move(items, id, to(where));
      assert.equal(r.ok, true, JSON.stringify([a, b, id]));
      const same = (list) => want(list).map((x) => [x[0], x[1], x[2], S.sameUnit(x[3], 'roll')]);
      assert.deepEqual(same(apply(items, r)), same(items), JSON.stringify([a, b, id]));
    }
  }
});

test('move: an empty line with a number to keep does not join another unit', () => {
  const items = [roll(3, { unit: 'pack', keep_quantity: null }), roll(0, { id: 'y', stored_location: 'pantry' })];
  assert.equal(move(items, 'y', to('Fridge')).why, 'unit');
  assert.equal(move(items, 'x', to('Pantry')).why, 'unit');
});

test('when a line ended is read from the ledger, so moving its outline changes nothing', () => {
  const line = { id: 'x', updated_at: '2026-03-09T10:00:00Z' };
  const ended = S.endTimes([{ item_id: 'x', action: 'ate', at: '2026-03-01T10:00:00Z' }, { item_id: 'x', action: 'kept', at: '2026-03-05T10:00:00Z' }]);
  assert.equal(S.endedAt(line, ended), '2026-03-01T10:00:00Z');
  assert.equal(S.endedAt({ id: 'y', updated_at: line.updated_at }, ended), line.updated_at);
});
