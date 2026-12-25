// The List table and the typed or pasted rows. Invented sample things only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../js/stock.js');
const M = require('../js/merge.js');
const G = require('../js/shape.js');
const Sprites = require('../js/sprites.js');
const L = require('../js/list.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const places = () => S.STARTING_PLACES.map((p) => Object.assign({}, p, { shelves: p.shelves.slice() }));
const idOf = (name) => S.STARTING_PLACES.find((p) => p.name === name).id;
const line = (o) => Object.assign({ id: 'i' + (++line.n), name: 'Thing', kind: 'dry', category: '', unit: '', quantity: 1, status: 'in_stock',
  stored_location: 'other', storage_id: null, shelf: 0, position: 0, expires_on: null, notes: '', keep_quantity: null, full_quantity: null,
  counted_on: S.isoDay(S.today()), daily_rate: null, shape: '', size_label: '', updated_at: new Date().toISOString() }, o);
line.n = 0;

// js/shelves.js on a stand-in page: its real rules for where a line shows, and nothing drawn.
function shelves(items, checks, storage) {
  const el = () => ({ addEventListener() {} });
  const WTC = { state: { items, checks, storage, shopping: [] }, places: () => storage.filter((p) => !p.removed), $: el, on() {} };
  const window = { WTC, WTCStock: S, WTCMerge: M, Sprites, WTCShape: G, WTCUtil: {}, addEventListener() {} };
  vm.runInNewContext(read('js/shelves.js'), { window, location: { hash: '' }, document: { addEventListener() {}, querySelector: el } });
  return WTC.shelves;
}
// js/pantry.js on a stand-in, so that saving writes the ledger as it does in the app.
function app(items, storage) {
  const checks = [];
  let n = 0;
  const SH = shelves(items, [], storage);
  const WTC = {
    state: { items, checks: [], storage },
    log: (it, action, amount) => checks.push([it.name, action, amount == null ? null : S.round2(amount)]),
    persist() {}, emit() {}, touch: (row) => { row.dirty = true; }, find: (id) => items.find((i) => i.id === id),
    todayIso: () => S.isoDay(S.today()), nowIso: () => new Date().toISOString()
  };
  vm.runInNewContext(read('js/pantry.js'), { window: { WTC, WTCStock: S, WTCUtil: { newUuid: () => 'new' + (++n) } } });
  const ctx = () => ({ places: WTC.state.storage, items, placeIdOf: SH.placeIdOf, shelfOf: SH.shelfOf, types: {} });
  const env = { storage, find: WTC.find, add: WTC.act.add, recount: WTC.recount, set: WTC.act.set, touch: WTC.touch,
    nextPosition: SH.nextPosition, newId: () => 'place' + (++n), nowIso: WTC.nowIso };
  const plan = (rows) => L.plan(rows, ctx());
  return { SH, checks, plan, items, storage, save: (rows) => L.save(plan(rows), env) };
}
const row = (o) => Object.assign({ name: '', quantity: '', unit: '', place: '', shelf: '' }, o);
const actions = (p) => p.lines.map((l) => l.action);

test('the table has the same lines as the shelves, ran-out outlines included', () => {
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
  const items = [
    line({ name: 'Here' }), line({ name: 'Here', status: 'used_up', keep_quantity: 2 }),
    line({ name: 'Kept', status: 'used_up', keep_quantity: 3, updated_at: day(300) }),
    line({ name: 'Not needed', status: 'used_up', keep_quantity: 0 }),
    line({ name: 'Lately', status: 'eaten', updated_at: day(5) }),
    line({ name: 'Long ago', status: 'eaten', updated_at: day(200) }),
    line({ name: 'Thrown', status: 'tossed' }),
    line({ name: 'Old tool', kind: 'tool', status: 'used_up' }),
    line({ name: 'Twice', status: 'used_up', updated_at: day(9) }), line({ name: 'Twice', status: 'used_up', updated_at: day(2) })
  ];
  const checks = [], storage = places(), SH = shelves(items, checks, storage);
  const drawn = [];
  storage.map((p) => p.id).concat('unsorted').forEach((id) => {
    for (let s = 0; s < 6; s++) for (const it of SH.linesOn(id, s)) drawn.push(it.id);
  });
  const table = L.tableLines(items, checks).map((it) => it.id);
  assert.deepEqual(table.slice().sort(), drawn.slice().sort());
  assert.deepEqual(table.map((id) => items.find((i) => i.id === id).name).sort(), ['Here', 'Kept', 'Lately', 'Twice']);
});

test('a name alone is a placeholder: not counted, put where such a thing goes', () => {
  const a = app([], places());
  const p = a.plan([row({ name: 'Olive oil' }), row({ name: 'Hammer' }), row({ name: 'Gizmo' }), row({})]);
  assert.deepEqual(p.lines.map((l) => [l.action, l.fields.quantity, l.kind, l.placeName]),
    [['add', null, 'food', 'Pantry'], ['add', null, 'tool', 'Tool shelf'], ['add', null, 'food', 'Pantry']]);
  assert.equal(p.changes, 3);
});

test('a place or shelf that is not there is made, once', () => {
  const a = app([], places());
  const rows = [row({ name: 'Soap', quantity: '2', unit: 'bar', place: 'Bathroom cabinet', shelf: 'Top shelf' }),
    row({ name: 'Floss', place: 'bathroom  cabinet' }), row({ name: 'Fuses', place: 'Pantry', shelf: 'Spare parts' }),
    row({ name: 'Twine', place: 'Pantry', shelf: 'spare parts' })];
  const p = a.plan(rows);
  assert.deepEqual(p.places.map((x) => [x.name, x.type, x.shelves]), [['Bathroom cabinet', 'cabinet', ['Top shelf']]]);
  assert.deepEqual(p.shelves.map((x) => x.names), [['Spare parts']]);
  assert.deepEqual(p.lines.map((l) => [l.placeName, l.shelf]), [['Bathroom cabinet', 0], ['Bathroom cabinet', 0], ['Pantry', 4], ['Pantry', 4]]);
  const done = a.save(rows);
  assert.deepEqual([done.added, done.places, done.shelves], [4, 1, 1]);
  const made = a.storage.find((x) => x.name === 'Bathroom cabinet');
  assert.equal(made.dirty, true);
  assert.equal(a.items.filter((i) => i.storage_id === made.id).length, 2);
  assert.deepEqual(a.items.filter((i) => i.storage_id === made.id).map((i) => i.position), [1, 2]);
  assert.equal(a.storage.find((x) => x.name === 'Pantry').shelves[4], 'Spare parts');
  assert.deepEqual(a.checks, []);    // new lines and new places are not use
});

test('only a place (and shelf) makes the empty container; a row nobody touched makes nothing', () => {
  const a = app([], places());
  let p = a.plan([row({ place: 'Linen closet' })]);
  assert.deepEqual(p.places.map((x) => [x.type, x.shelves]), [['closet', L.NEW_SHELVES.closet]]);
  assert.deepEqual([p.changes, p.lines.length], [1, 0]);
  p = a.plan([row({ place: 'Pantry', shelf: 'Spice rack' })]);
  assert.deepEqual([p.shelves[0].names, p.changes], [['Spice rack'], 1]);
  assert.equal(a.plan([row({ place: 'Pantry', shelf: 'cans' })]).changes, 0);
  assert.equal(a.plan([row({ place: 'Nook', touched: false })]).changes, 0);
  assert.deepEqual(actions(a.plan([row({ shelf: 'Top' })])), ['bad']);
});

test('typing what is already there counts it again: less is used, more is not, a move is not', () => {
  const items = [line({ name: 'Rice', quantity: 3, unit: 'bag', stored_location: 'pantry' }),
    line({ name: 'Rope', quantity: 2, storage_id: idOf('Tool shelf'), kind: 'tool' }),
    line({ name: 'Candles', quantity: 6, storage_id: idOf('Supply closet'), kind: 'supply' })];
  const a = app(items, places());
  const rows = [row({ name: 'rice', quantity: '1', unit: 'bags' }), row({ name: 'Rope', place: 'Tool shelf', shelf: 'floor' }),
    row({ name: 'Candles', quantity: '9', place: 'supply closet', shelf: 'Top' })];
  assert.deepEqual(actions(a.plan(rows)), ['update', 'update', 'update']);
  assert.equal(a.save(rows).changed, 3);
  assert.deepEqual(a.checks, [['Rice', 'ate', 2], ['Candles', 'kept', null]]);
  assert.deepEqual([items[0].quantity, items[0].unit, items[1].shelf, items[2].quantity, items[2].shelf, items.length], [1, 'bag', 1, 9, 0, 3]);
  assert.deepEqual(actions(a.plan([row({ name: 'Rice' }), row({ name: 'Rope', quantity: '2', place: 'Tool shelf' })])), ['same', 'same']);
});

test('none left marks a used-up thing, in the ledger', () => {
  const items = [line({ name: 'Matches', kind: 'supply', quantity: 2, unit: 'box', storage_id: idOf('Supply closet') })];
  const a = app(items, places());
  a.save([row({ name: 'Matches', quantity: '0' })]);
  assert.equal(items[0].status, 'used_up');
  assert.deepEqual(a.checks, [['Matches', 'ate', 2]]);
});

test('a supply stays a supply when its line is typed again, and a new one is never food', () => {
  const items = [line({ name: 'Lamp oil', kind: 'supply', quantity: 1, storage_id: idOf('Supply closet') })];
  const a = app(items, places());
  a.save([row({ name: 'Lamp oil', quantity: '2', kind: 'food' }), row({ name: 'Toilet paper' }), row({ name: 'Batteries', place: 'Pantry' }),
    row({ name: 'Detergent' }), row({ name: 'Mystery part', place: 'Supply closet' })]);
  assert.equal(items[0].kind, 'supply');
  assert.deepEqual(items.map((i) => i.kind), ['supply', 'supply', 'supply', 'supply', 'supply']);
  assert.ok(items.every((i) => !S.isFood(i)));
});

test('the same thing in another place is another line that looks and counts as before', () => {
  const before = line({ name: 'Paper towels', kind: 'supply', status: 'used_up', quantity: 0, unit: 'roll', storage_id: idOf('Supply closet'),
    shelf: 2, position: 7, shape: 'towel', size_label: 'big', full_quantity: 6, keep_quantity: 4, decay_curve: 'quadratic' });
  const a = app([before], places());
  a.save([row({ name: 'Paper towels', quantity: '3' })]);
  const it = a.items[1];
  assert.deepEqual([it.kind, it.unit, it.quantity, it.storage_id, it.shelf, it.position, it.shape, it.size_label, it.full_quantity,
    it.keep_quantity, it.decay_curve, it.status],
    ['supply', 'roll', 3, idOf('Supply closet'), 2, 7, 'towel', 'big', 6, 4, 'quadratic', 'in_stock']);
  a.save([row({ name: 'Paper towels', quantity: '2', place: 'Attic', shelf: 'Bulk supplies' })]);
  assert.deepEqual([a.items.length, a.items[2].storage_id, a.items[2].shelf, a.items[2].keep_quantity], [3, idOf('Attic'), 2, 4]);
});

test('a row that cannot be saved says why, and the others still are', () => {
  const items = [line({ name: 'Foil', storage_id: idOf('Pantry'), stored_location: 'pantry' }), line({ name: 'Foil', storage_id: idOf('Attic') })];
  const a = app(items, places());
  const p = a.plan([row({ name: 'Nails', quantity: 'some' }), row({ quantity: '2' }), row({ name: 'Foil', quantity: '2' }),
    row({ name: 'Glue' }), row({ name: 'glue' }), row({ name: 'Tape', place: 'x'.repeat(61) })]);
  assert.deepEqual(actions(p), ['bad', 'bad', 'bad', 'add', 'bad', 'bad']);
  assert.match(p.lines[2].why, /Pantry and Attic/);
  assert.match(p.lines[4].why, /Row 4/);
  assert.equal(p.changes, 1);
  assert.equal(p.places.length, 0);
});

test('the Add, parse and restock scripts stay readable to iOS 12', () => {
  for (const file of ['capture', 'parse', 'restock', 'list']) {
    const code = read(`js/${file}.js`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
    assert.doesNotMatch(code, /\?\.(?!\d)|\?\?|=>|\bconst\s|\blet\s|Object\.fromEntries/, file);
  }
});
