// The rules of Arrange that need no page. Invented sample things only. Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../js/stock.js');
const A = require('../js/arrange.js');

const PLACES = S.STARTING_PLACES;
const place = (name) => PLACES.find((p) => p.name === name);
const line = (id, o) => Object.assign({ id, name: 'Thing ' + id, kind: 'supply', unit: '', quantity: 1, status: 'in_stock',
  stored_location: 'other', storage_id: place('Supply closet').id, shelf: 0, position: 0, expires_on: null, notes: '' }, o);
// The order shelves.js draws: position, then category, then name.
const drawn = (lines) => lines.slice().sort((a, b) => (+a.position || 0) - (+b.position || 0) ||
  String(a.name).localeCompare(String(b.name))).map((x) => x.id);
const apply = (lines, changes, key) => lines.forEach((x) => changes.forEach((c) => { if (c.id === x.id) Object.assign(x, c[key || 'set']); }));

// A move to a spot on a shelf of the supply closet; then the changes, applied.
function moveTo(lines, id, shelf, index, where) {
  const item = lines.find((x) => x.id === id), to = where === undefined ? place('Supply closet') : where;
  const there = lines.filter((x) => x.id !== id && x.storage_id === (to && to.id) && x.shelf === shelf && x.status === 'in_stock');
  const order = drawn(there).map((i) => there.find((x) => x.id === i));
  const r = A.plan(S, item, { place: to, shelf, lines: order, index: index == null ? order.length : index }, lines, PLACES);
  apply(lines, r.changes);
  return r;
}
const onShelf = (lines, shelf) => drawn(lines.filter((x) => x.shelf === shelf && x.status === 'in_stock'));

test('order: the ends and a gap between two need no other line changed', () => {
  const lines = [line('a', { position: 1 }), line('b', { position: 2 }), line('c', { position: 3 })];
  for (const [index, want] of [[0, 'dabc'], [3, 'abcd'], [1, 'adbc'], [2, 'abdc']]) {
    const here = lines.map((x) => Object.assign({}, x)).concat(line('d', { shelf: 1 }));
    const r = moveTo(here, 'd', 0, index);
    assert.equal(r.changes.length, 1, want);
    assert.equal(onShelf(here, 0).join(''), want);
  }
});

test('order: a shelf never arranged (all at 0) gets numbers only where needed', () => {
  const fresh = () => ['a', 'b', 'c', 'd', 'e'].map((id) => line(id)).concat(line('x', { shelf: 1 }));
  for (let index = 0; index <= 5; index++) {
    const lines = fresh(), r = moveTo(lines, 'x', 0, index);
    const want = ['a', 'b', 'c', 'd', 'e'];
    want.splice(index, 0, 'x');
    assert.deepEqual(onShelf(lines, 0), want, 'at ' + index);
    assert.ok(r.changes.length <= 1 + Math.min(index, 5 - index), 'the smaller side is renumbered');
  }
});

test('order: many moves in a row come out as asked', () => {
  const lines = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => line(id));
  let seed = 7;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 400; i++) {
    const order = onShelf(lines, 0), id = order[next(order.length)], others = order.filter((x) => x !== id), index = next(others.length + 1);
    moveTo(lines, id, 0, index);
    others.splice(index, 0, id);
    assert.deepEqual(onShelf(lines, 0), others, 'move ' + i);
  }
});

test('order: making room leaves finished lines alone when it can', () => {
  const there = [line('a', { status: 'used_up', quantity: 0 }), line('b'), line('c'), line('d')];
  const room = A.spot(there, 2);
  assert.deepEqual(room.changes.map((c) => c.id), ['c', 'd']);
  assert.ok(room.position > 0 && room.changes[0].set.position > room.position);
});

test('onto another thing: take its spot', () => {
  const ids = ['a', 'b', 'c'];
  const order = (moved, target) => { const out = ids.filter((x) => x !== moved); out.splice(A.onThing(ids, moved, target), 0, moved); return out.join(''); };
  assert.equal(order('a', 'b'), 'bac');
  assert.equal(order('a', 'c'), 'bca');
  assert.equal(order('c', 'a'), 'cab');
  assert.equal(A.onThing(ids, 'a', 'a'), null);
  assert.equal(A.onThing(['b', 'c'], 'x', 'c'), 1);      // from another shelf: before it
});

test('between things: read left to right, row by row', () => {
  const box = (left, top) => ({ left, right: left + 80, top, bottom: top + 138 });
  const boxes = [box(0, 0), box(84, 0), box(0, 138)];
  assert.equal(A.indexAt(boxes, 10, 50), 0);
  assert.equal(A.indexAt(boxes, 60, 50), 1);
  assert.equal(A.indexAt(boxes, 300, 50), 2);      // past the end of the first row: before the next row
  assert.equal(A.indexAt(boxes, 60, 200), 3);
  assert.equal(A.indexAt([], 5, 5), 0);
});

test('a plain move changes one line; to another place it goes to that place', () => {
  const lines = [line('a')];
  const r = moveTo(lines, 'a', 0, 0, place('Freezer'));
  assert.deepEqual([r.ok, r.into, r.changes.length], [true, null, 1]);
  assert.deepEqual([lines[0].storage_id, lines[0].stored_location, lines[0].position], [place('Freezer').id, 'freezer', 1]);
});

test('moving onto the same thing combines, and needs no room on the shelf', () => {
  const lines = [line('a', { name: 'Soap', quantity: 2 }), line('b', { name: 'Soap', quantity: 1, storage_id: place('Attic').id }),
    line('c'), line('d')];
  const r = moveTo(lines, 'b', 0, 1);
  assert.deepEqual([r.ok, r.into, r.changes.map((c) => c.id)], [true, 'a', ['b', 'a']]);
  assert.deepEqual([lines[0].quantity, lines[1].status], [3, 'used_up']);
});

test('a refused move changes nothing, and says why in plain words', () => {
  const lines = [line('a', { name: 'Rice', unit: 'bag (2 kg)' }), line('b', { name: 'Rice', unit: 'lb', storage_id: place('Attic').id })];
  const before = JSON.stringify(lines);
  const r = moveTo(lines, 'b', 0, 0);
  assert.deepEqual([r.ok, r.why, r.changes], [false, 'unit', []]);
  assert.equal(JSON.stringify(lines), before);
  assert.equal(A.refusal(r.why, lines[1], lines[0], 'Supply closet, Top shelf'), 'Not moved. “Rice” is already in Supply closet, Top shelf, counted in “bag”. ' +
    'This one is counted in “lb”, and nothing is converted. Count them the same way first.');
  lines[1].quantity = null;
  assert.equal(moveTo(lines, 'b', 0, 0).why, 'count');
  assert.match(A.refusal('count', lines[1], lines[0], 'Attic'), /this one has no count, so the total is unknown\. Count it first\.$/);
  assert.match(A.refusal('count', lines[0], lines[1], 'Attic'), /that one has no count/);
});

// js/pantry.js on a stand-in page, to see what a move and its undo write.
function pantry(lines) {
  const checks = [];
  const WTC = {
    state: { items: lines, checks }, log: (it, action) => checks.push(action), persist() {}, emit() {},
    touch: (row) => { row.dirty = true; }, find: (id) => lines.find((i) => i.id === id),
    todayIso: () => S.isoDay(S.today()), nowIso: () => new Date().toISOString()
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'pantry.js'), 'utf8'), { window: { WTC, WTCStock: S, WTCUtil: {} } });
  return { WTC, checks };
}
const undo = (r) => r.changes.map((c) => ({ id: c.id, set: c.was }));

test('a move and its undo write nothing in the ledger, and undo puts every line back', () => {
  const lines = [line('a', { name: 'Soap', quantity: 2 }), line('b', { name: 'Soap', quantity: 1, shelf: 0, storage_id: place('Attic').id }),
    line('c'), line('d')];
  const { WTC, checks } = pantry(lines);
  const facts = () => lines.map((x) => [x.id, x.storage_id, x.shelf, x.position, x.quantity, x.status, x.stored_location]);
  const before = facts();
  const steps = [];
  for (const [id, shelf, index] of [['d', 0, 1], ['c', 2, 0], ['b', 0, 0]]) {      // reorder, another shelf, combine
    const item = WTC.find(id), there = lines.filter((x) => x.id !== id && x.shelf === shelf && x.storage_id === place('Supply closet').id);
    const r = A.plan(S, item, { place: place('Supply closet'), shelf, lines: there, index }, lines, PLACES);
    assert.ok(r.ok);
    WTC.act.apply(r.changes);
    assert.ok(A.untouched(r.changes, WTC.find), 'just written, so it can be undone');
    steps.push(r);
  }
  while (steps.length) {
    const r = steps.pop();
    assert.ok(A.untouched(r.changes, WTC.find));
    WTC.act.apply(undo(r));
  }
  assert.deepEqual(facts(), before);
  assert.deepEqual(checks, []);
});

test('undo is refused once a moved line was changed since', () => {
  const lines = [line('a', { name: 'Soap', quantity: 2 }), line('b', { name: 'Soap', quantity: 1, storage_id: place('Attic').id })];
  const r = moveTo(lines, 'b', 0, 0);
  const find = (id) => lines.find((x) => x.id === id);
  assert.ok(A.untouched(r.changes, find));
  lines[0].quantity = 2.5;          // some was used on another device
  assert.ok(!A.untouched(r.changes, find));
  lines[0].quantity = '3';          // the database may hand a number back as text
  assert.ok(A.untouched(r.changes, find));
  assert.ok(!A.untouched(r.changes, () => undefined));
});
