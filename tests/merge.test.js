// Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/merge.js');

const T = (minute) => `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000Z`;        // as the device writes a time
const DB = (minute) => `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000000+00:00`; // as the database does
const local = (o) => Object.assign({ id: 'a', name: 'Rice', quantity: 2, updated_at: DB(0), base_at: DB(0), synced: true, dirty: false }, o);
const server = (o) => Object.assign({ id: 'a', name: 'Rice', quantity: 2, updated_at: DB(0) }, o);
const edited = (minute, o) => local(Object.assign({ dirty: true, updated_at: T(minute) }, o));
const AT = { at: T(30) };

test('times: the database and the device write them differently', () => {
  assert.equal(M.time(DB(1)), M.time(T(1)));
  assert.equal(M.time('2026-12-22 10:01:00+00'), M.time(T(1)));
  assert.equal(M.time('2026-12-22T11:01:00+01:00'), M.time(T(1)));
  assert.ok(M.time('2026-12-22T10:01:00.000001+00:00') > M.time(T(1)));
  assert.equal(M.time(null), 0);
});

test('a row not changed here takes the database copy, even an older one', () => {
  const r = M.merge([local({ updated_at: DB(5), base_at: DB(5), note_here: 1 })], [server({ quantity: 9, updated_at: DB(2) })]);
  assert.deepEqual([r.rows[0].quantity, r.rows[0].dirty, r.rows[0].synced, r.rows[0].base_at, r.rows[0].note_here], [9, false, true, DB(2), 1]);
  assert.deepEqual(r.clashes, []);
});

test('new rows on either side are kept; a row gone from the database is dropped unless unsent', () => {
  const rows = [local({ id: 'gone' }), local({ id: 'new', synced: false, dirty: true }), local({ id: 'waiting', dirty: true }),
    local({ id: 'seed', synced: false, dirty: false })];
  const pulled = [server({ id: 'theirs' })];
  const r = M.merge(rows, pulled);
  assert.deepEqual(r.rows.map((x) => x.id), ['theirs', 'new', 'waiting']);
  assert.deepEqual([r.rows[0].synced, r.rows[0].dirty, r.rows[0].base_at], [true, false, DB(0)]);
  assert.deepEqual(M.merge(rows, pulled, { partial: true }).rows.map((x) => x.id), ['theirs', 'gone', 'new', 'waiting', 'seed']);
});

test('changed here only: the change waits to be sent, and is no clash', () => {
  const r = M.merge([edited(3, { quantity: 1 })], [server()]);
  assert.deepEqual([r.rows[0].quantity, r.rows[0].dirty, r.rows[0].updated_at, r.rows[0].base_at], [1, true, T(3), DB(0)]);
  assert.deepEqual(r.clashes, []);
});

test('changed on both sides: the later change wins, whichever side, and the clash says what lost', () => {
  const mine = M.merge([edited(7, { quantity: 1 })], [server({ quantity: 5, updated_at: DB(4) })], AT);
  assert.deepEqual([mine.rows[0].quantity, mine.rows[0].dirty, mine.rows[0].base_at], [1, true, DB(4)]);
  assert.deepEqual(mine.clashes, [{ id: 'a', name: 'Rice', at: T(30), winner: 'device', device_at: T(7), database_at: DB(4),
    kept: { quantity: 1 }, lost: { quantity: 5 } }]);
  const theirs = M.merge([edited(3, { quantity: 1 })], [server({ quantity: 5, updated_at: DB(4) })], AT);
  assert.deepEqual([theirs.rows[0].quantity, theirs.rows[0].dirty, theirs.rows[0].updated_at], [5, false, DB(4)]);
  assert.deepEqual([theirs.clashes[0].winner, theirs.clashes[0].kept, theirs.clashes[0].lost], ['database', { quantity: 5 }, { quantity: 1 }]);
  // Once noticed, the same database change is not listed again.
  assert.equal(M.merge(mine.rows, [server({ quantity: 5, updated_at: DB(4) })]).clashes.length, 0);
});

test('the same change on both sides is not a clash, and nothing is left to send', () => {
  const r = M.merge([edited(3, { quantity: 5 })], [server({ quantity: 5, updated_at: DB(4) })]);
  assert.deepEqual([r.rows[0].dirty, r.clashes.length], [false, 0]);
});

test('a column the device row never had is not a change, and is filled in when its change wins', () => {
  const r = M.merge([edited(7, { quantity: 1 })], [server({ shelf: 2, shape: 'bag', updated_at: DB(4) })]);
  assert.deepEqual([r.rows[0].shelf, r.rows[0].shape, r.rows[0].quantity], [2, 'bag', 1]);
  assert.deepEqual(r.clashes[0].kept, { quantity: 1 });
});

test('a slow device clock: an unopposed change is stamped after the version it was made on', () => {
  const r = M.merge([edited(1, { quantity: 1, updated_at: T(1), base_at: DB(8) })], [server({ updated_at: DB(8) })]);
  assert.equal(r.clashes.length, 0);
  assert.equal(r.rows[0].dirty, true);
  assert.ok(M.time(r.rows[0].updated_at) > M.time(DB(8)));
});

test('a row from before base_at: only a database time later than the change here counts as a clash', () => {
  const old = (minute) => edited(minute, { quantity: 1, base_at: undefined });
  assert.equal(M.merge([old(7)], [server({ updated_at: DB(4) })]).clashes.length, 0);
  assert.equal(M.merge([old(3)], [server({ updated_at: DB(4) })]).clashes[0].winner, 'database');
});

test('a table without updated_at: the unsent change stays, a removal too', () => {
  const list = { id: 'a', name: 'Milk', ticked: true, updated_at: T(1), synced: true, dirty: true };
  const theirs = { id: 'a', name: 'Milk', ticked: false };
  const r = M.merge([list], [theirs]);
  assert.deepEqual([r.rows[0].ticked, r.rows[0].dirty, r.clashes.length], [true, true, 0]);
  const gone = M.merge([Object.assign({}, list, { ticked: false, removed: true })], [theirs]);
  assert.deepEqual([gone.rows[0].removed, gone.rows[0].dirty], [true, true]);
});

test('a removal against a later change in the database: the row comes back, and it is listed', () => {
  const r = M.merge([edited(3, { removed: true })], [server({ quantity: 5, updated_at: DB(4) })]);
  assert.equal(r.rows[0].removed, undefined);
  assert.equal(r.clashes[0].lost.removed, true);
});

test('inputs are not altered', () => {
  const rows = [edited(7, { quantity: 1 })], pulled = [server({ quantity: 5, updated_at: DB(4) })];
  const before = JSON.stringify([rows, pulled]);
  M.merge(rows, pulled);
  assert.equal(JSON.stringify([rows, pulled]), before);
});

test('push: the filter refuses to overwrite a later change', () => {
  assert.equal(M.guard({ id: 'a', updated_at: DB(1) }), 'id=eq.a&updated_at=lte.2026-12-22T10%3A01%3A00.000000%2B00%3A00');
  assert.equal(M.guard({ id: 'a' }), 'id=eq.a');
});

test('push: a patch that matched nothing', () => {
  const later = M.afterMiss(edited(3, { quantity: 1 }), server({ quantity: 5, updated_at: DB(4) }), AT);
  assert.deepEqual([later.action, later.row.quantity, later.row.dirty, later.clash.winner], ['take', 5, false, 'database']);
  const slow = M.afterMiss(edited(1, { quantity: 1, base_at: DB(8) }), server({ updated_at: DB(8) }));
  assert.deepEqual([slow.action, slow.row.quantity, slow.clash], ['retry', 1, null]);
  assert.ok(M.time(slow.row.updated_at) > M.time(DB(8)));
  const none = M.afterMiss(edited(3), null);
  assert.deepEqual([none.action, none.row.synced, none.row.dirty], ['insert', false, true]);
});

test('push: once accepted, the row is clean unless it changed again on the way', () => {
  const row = M.sent(edited(3, { synced: false }), T(3));
  assert.deepEqual([row.synced, row.dirty, row.base_at], [true, false, T(3)]);
  const again = M.sent(edited(5), T(3));
  assert.deepEqual([again.dirty, again.base_at], [true, T(3)]);
  // The pull that follows sees our own change: the newer edit still waits, with no clash.
  assert.equal(M.merge([again], [server({ updated_at: DB(3) })]).clashes.length, 0);
});
