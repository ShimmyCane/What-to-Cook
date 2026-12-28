// js/sync.js against a stand-in database: what a device with lines from before the shelves does at its first
// sync, and what happens to a line whose place is gone. Invented sample things only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../js/stock.js');
const M = require('../js/merge.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const FRIDGE = S.STARTING_PLACES[0];
const at = (day) => `2026-01-${day}T00:00:00.000Z`;

// Only what sync.js asks of PostgREST: eq, is.null, lte and ilike without wildcards, and the foreign key.
function database(tables) {
  const match = (row, query) => query.split('&').every((part) => {
    const [key, ...rest] = part.split('=');
    const value = decodeURIComponent(rest.join('='));
    if (['select', 'order', 'limit'].includes(key)) return true;
    if (value === 'is.null') return row[key] == null;
    const [, op, v] = value.match(/^(eq|lte|ilike)\.([\s\S]*)$/);
    if (op === 'eq') return String(row[key]) === v;
    if (op === 'lte') return M.time(row[key]) <= M.time(v);
    return String(row[key]).toLowerCase() === v.toLowerCase();
  });
  const rows = (t) => tables[t] || (tables[t] = []);
  function accept(t, row) {
    if (t === 'wtc_items' && row.storage_id && !rows('wtc_storage').some((p) => p.id === row.storage_id)) {
      const e = new Error('insert or update violates foreign key constraint');
      e.status = 409;
      throw e;
    }
  }
  const done = (fn) => new Promise((ok) => ok({ data: fn() }));
  return {
    session: () => ({ email: 'sample' }),
    explain: (e) => e.message,
    select: (t, q) => done(() => rows(t).filter((r) => match(r, q)).map((r) => Object.assign({}, r))),
    upsert: (t, list) => done(() => list.forEach((row) => {
      accept(t, row);
      const old = rows(t).find((r) => r.id === row.id);
      if (old) Object.assign(old, row); else rows(t).push(Object.assign({}, row));
    })),
    patch: (t, q, body) => done(() => { accept(t, body); return rows(t).filter((r) => match(r, q)).map((r) => Object.assign(r, body)); }),
    remove: (t, q) => done(() => { tables[t] = rows(t).filter((r) => !match(r, q)); })
  };
}

function device(tables, local) {
  const state = Object.assign({ items: [], checks: [], transcripts: [], shopping: [], notes: [], foods: [] }, local);
  state.storage = S.STARTING_PLACES.map((p) => Object.assign({}, p, { synced: false, dirty: false }));
  const errors = [];
  const WTC = {
    state, KEY: {}, $: () => ({}), emit() {}, saveLocal() {}, write() {}, nowIso: () => new Date().toISOString(),
    reportError: (m) => errors.push(m), places: () => state.storage.filter((p) => !p.removed),
    find: (id) => state.items.find((i) => i.id === id),
    refill: (list, rows) => { list.length = 0; rows.forEach((r) => list.push(r)); }
  };
  const window = { WTC, WTCDb: database(tables), WTCStock: S, WTCMerge: M, WTCStore: { readList: () => [] },
    WTCUtil: { isUuid: (s) => /^[0-9a-f-]{36}$/.test(s), newUuid: () => UUID(999) } };
  vm.runInNewContext(read('js/sync.js'), { window, setTimeout, clearTimeout });
  return { state, errors, sync: () => WTC.sync.start() };
}
const places = () => S.STARTING_PLACES.map((p) => Object.assign({}, p, { updated_at: at('01') }));
const line = (o) => Object.assign({ name: 'widget', quantity: 1, unit: '', status: 'in_stock', stored_location: 'fridge', storage_id: null,
  expires_on: null, updated_at: at('01') }, o);

test('first sync of an old device: its lines stay one each, and places come from the database', async () => {
  const tables = { wtc_storage: places(), wtc_items: [line({ id: UUID(1), storage_id: FRIDGE.id, shelf: 2 })] };
  // The same thing typed on this device before the update and never sent: no storage_id, no new columns.
  const old = { id: UUID(2), name: 'Widget', quantity: 3, unit: '', status: 'in_stock', stored_location: 'fridge', expires_on: null,
    synced: false, dirty: true, updated_at: at('02') };
  const d = device(tables, { items: [old], checks: [{ id: UUID(50), item_id: UUID(2), action: 'kept', at: at('02'), synced: false }] });
  await d.sync();
  assert.deepEqual(d.errors, []);
  assert.equal(tables.wtc_items.length, 1);
  assert.equal(d.state.items.length, 1);
  assert.equal(tables.wtc_items[0].quantity, 3);
  assert.equal(tables.wtc_items[0].storage_id, FRIDGE.id, 'where it was put stays');
  assert.equal(tables.wtc_items[0].shelf, 2);
  assert.equal(tables.wtc_checkins[0].item_id, UUID(1), 'the ledger row follows the line');
  assert.equal(d.state.storage.length, 11);
});

test('a line whose place was removed elsewhere goes to the default place instead of being refused for ever', async () => {
  const tables = { wtc_storage: places(), wtc_items: [] };
  const d = device(tables, { items: [line({ id: UUID(3), name: 'gadget', storage_id: UUID(77), synced: false, dirty: true })] });
  await d.sync();
  assert.deepEqual(d.errors, []);
  assert.equal(tables.wtc_items.length, 1);
  assert.equal(tables.wtc_items[0].storage_id, null);
});

test('a check-in whose answer was lost is not counted twice', async () => {
  const check = { id: UUID(60), item_id: UUID(1), action: 'ate', quantity_used: 1, at: at('03') };
  const tables = { wtc_storage: places(), wtc_items: [line({ id: UUID(1) })], wtc_checkins: [Object.assign({}, check)] };
  const d = device(tables, { checks: [Object.assign({ synced: false }, check)] });
  await d.sync();
  assert.equal(d.state.checks.length, 1);
});

test('a note ticked off here is sent, and a pull does not undo it first', async () => {
  const there = { id: UUID(70), text: 'Sample to-do', page: 'remember:todo', version: '0', noted_at: at('01'), status: 'open' };
  const tables = { wtc_storage: places(), wtc_items: [], wtc_notes: [Object.assign({}, there)] };
  const here = { id: UUID(70), text: 'Sample to-do', where: 'remember:todo', version: '0', at: at('01'), status: 'done', synced: true, dirty: true };
  const d = device(tables, { notes: [here] });
  await d.sync();
  assert.deepEqual(d.errors, []);
  assert.equal(tables.wtc_notes[0].status, 'done');
  assert.equal(d.state.notes.length, 1);
  assert.equal(d.state.notes[0].status, 'done');
});
