// The page shell and the line actions behind Shelves. Invented sample things only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../js/stock.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('index.html links the shelf files with the current version, in an order that loads', () => {
  const version = read('js/config.js').match(/version: '([\d.]+)'/)[1];
  const html = read('index.html');
  assert.ok(html.includes(`href="shelves.css?v=${version}"`), 'shelves.css');
  const scripts = [...html.matchAll(/<script src="js\/(\w+)\.js\?v=([\d.]+)"/g)];
  scripts.forEach(([, name, v]) => assert.equal(v, version, name));
  const at = (name) => { const i = scripts.findIndex((s) => s[1] === name); assert.ok(i !== -1, name); return i; };
  for (const [first, then] of [['merge', 'sync'], ['sprites', 'shelves'], ['shape', 'shelves'], ['pantry', 'shelves'],
    ['shelves', 'arrange'], ['shelves', 'list'], ['settings', 'app']]) assert.ok(at(first) < at(then), `${first} before ${then}`);
});

test('the scripts that hold the screens stay readable to iOS 12', () => {
  for (const file of ['core', 'sync', 'pantry', 'shelves', 'arrange', 'list', 'app', 'settings']) {
    const code = read(`js/${file}.js`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
    assert.doesNotMatch(code, /\?\.(?!\d)|\?\?|=>|\bconst\s|\blet\s|Object\.fromEntries/, file);
  }
});

// js/pantry.js on a stand-in page: the state, the ledger and nothing else.
function pantry() {
  const items = [], checks = [];
  let n = 0;
  const WTC = {
    state: { items, checks },
    log: (it, action, amount) => checks.push([it.name, action, amount == null ? null : S.round2(amount)]),
    persist() {}, emit() {}, touch: (row) => { row.dirty = true; }, find: (id) => items.find((i) => i.id === id),
    todayIso: () => S.isoDay(S.today()), nowIso: () => new Date().toISOString()
  };
  vm.runInNewContext(read('js/pantry.js'), { window: { WTC, WTCStock: S, WTCUtil: { newUuid: () => 'id' + (++n) } } });
  return { WTC, checks, make: (o) => WTC.act.add(Object.assign({ name: 'Widget' }, o)) };
}

test('a lower count is logged as used, any other change as no use', () => {
  const { WTC, checks, make } = pantry();
  const it = make({ quantity: 3, unit: 'can' });
  WTC.act.setAmount(it, 1);
  WTC.act.setAmount(it, 4);
  WTC.act.setAmount(it, 4);    // nothing changed: nothing written
  WTC.recount(it, 2, 'box');   // another unit: not comparable, so not use
  assert.deepEqual(checks, [['Widget', 'ate', 2], ['Widget', 'kept', null], ['Widget', 'kept', null]]);
});

test('empty ends a thing that is used up, not a tool; putting some back revives the line', () => {
  const { WTC, checks, make } = pantry();
  const soap = make({ kind: 'supply', quantity: 0.5, unit: 'bottle' }), saw = make({ name: 'Saw', kind: 'tool', quantity: 1 });
  WTC.act.setAmount(soap, 0);
  WTC.act.setAmount(saw, 0);
  assert.equal(soap.status, 'used_up');
  assert.equal(saw.status, 'in_stock');
  WTC.act.setAmount(soap, 1);
  assert.equal(soap.status, 'in_stock');
  assert.equal(soap.quantity, 1);
  assert.deepEqual(checks.map((c) => c[1]), ['ate', 'ate', 'kept']);
});

test('used some, used up, tossed and still here each write the ledger', () => {
  const { WTC, checks, make } = pantry();
  const a = make({ name: 'A', quantity: 2 }), b = make({ name: 'B', quantity: 2 }), c = make({ name: 'C' });
  WTC.act.use(a, 5);
  assert.equal(a.status, 'used_up');
  WTC.act.finish(b);
  WTC.act.keep(c);
  WTC.act.toss(c);
  assert.deepEqual(checks, [['A', 'ate', 2], ['B', 'ate', 2], ['C', 'kept', null], ['C', 'tossed', null]]);
  assert.equal(c.reviewed_on, WTC.todayIso());
});

test('a new line is complete, and a move is not use', () => {
  const { WTC, checks, make } = pantry();
  const it = make({ name: 'Gadget' });
  for (const k of ['shelf', 'position', 'shape', 'size_label', 'decay_curve', 'category', 'unit', 'notes']) assert.notEqual(it[k], null, k);
  assert.equal(it.counted_on, null);
  WTC.act.apply([{ id: it.id, set: { shelf: 2 } }]);
  assert.equal(it.shelf, 2);
  assert.equal(checks.length, 0);
});
