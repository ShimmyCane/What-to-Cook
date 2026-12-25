/* What to Make — latest-wins merge of the device's rows with the database's.
 * Pure: no page, no storage, no network, so the tests run in Node (tests/merge.test.js).
 * For rows that change (wtc_items, wtc_storage, wtc_shopping, wtc_foods). The ledger is append-only and
 * cannot clash: it does not come through here.
 *
 * What a device row carries besides its columns:
 *   dirty       changed here and not sent yet
 *   synced      the database has had this row
 *   updated_at  when it was last changed, here or there (WTC.touch sets it)
 *   base_at     the database's updated_at this device last saw: how "changed there too" is known
 *   removed     (optional) deleted here, waiting to be deleted there
 *
 * The rules:
 *   - A row not changed here takes the database's copy, whatever its time: the database is the record.
 *   - Changed here only: the device's copy stays, to be sent.
 *   - Changed on both sides: the later updated_at wins (a tie goes to the database) and a clash is listed.
 *   - A table without updated_at (wtc_shopping) cannot be compared: the unsent change wins, no clash.
 *
 * A clash, for the log in Settings:
 *   { id, name, at (when noticed), winner: 'device' | 'database', device_at, database_at,
 *     kept: { field: value, ... }, lost: { field: value, ... } }     only the fields that differ
 *
 * How sync uses it:
 *   pull:  var r = WTCMerge.merge(state.items, res.data, { partial: res.data.length === LIMIT });
 *          WTC.refill(state.items, r.rows); add r.clashes to the log.
 *          Do not run it while a push is in flight: rows are replaced, not changed in place.
 *          The select must name every column the device can change, updated_at included.
 *   push:  var stamp = row.updated_at;
 *          PATCH with WTCMerge.guard(row) as the filter, asking for "Prefer: return=representation".
 *          A row came back: WTCMerge.sent(row, stamp). Nothing came back: GET the row by id and call
 *          WTCMerge.afterMiss(row, found). After an insert, sent(row, stamp) too. */
(function (root) {
  'use strict';
  var META = ['id', 'updated_at', 'created_at', 'created_by', 'synced', 'dirty', 'base_at'];

  // Microseconds since 1970. Database times carry six decimals; older Safari is safest given three or none.
  function time(s) {
    var m = String(s || '').replace(' ', 'T').match(/^(.*T\d\d:\d\d(?::\d\d)?)(?:\.(\d+))?(Z|[+-]\d\d(?::?\d\d)?)?$/);
    if (!m) return Date.parse(s) * 1000 || 0;
    var zone = m[3] || 'Z';
    if (zone.length === 3) zone += ':00';
    return (Date.parse(m[1] + zone) || 0) * 1000 + Number(((m[2] || '') + '000000').slice(0, 6));
  }
  function unsent(r) { return !!r.dirty || (r.dirty === undefined && !r.synced); }
  function same(a, b) {
    if (a == null || b == null) return a == null && b == null;
    if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
    if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
    return a === b;
  }
  // The fields the two sides disagree on. A column the device row does not have at all is not a change.
  function differences(local, server, fields) {
    var out = (fields || Object.keys(server)).filter(function (k) {
      return META.indexOf(k) === -1 && local[k] !== undefined && !same(local[k], server[k]);
    });
    if (local.removed) out.push('removed');
    return out;
  }
  function only(row, keys) {
    var out = {};
    keys.forEach(function (k) { out[k] = row[k] === undefined ? null : row[k]; });
    return out;
  }

  // The database's copy, keeping anything only the device holds.
  function takeServer(local, server) {
    var row = Object.assign({}, local, server, { synced: true, dirty: false });
    delete row.removed;
    if (server.updated_at) row.base_at = server.updated_at;
    return row;
  }
  // The device's copy, still to be sent; columns it did not have are filled from the database.
  function keepDevice(local, server) {
    var row = Object.assign({}, server, local, { synced: true, dirty: true });
    if (server.updated_at) {
      row.base_at = server.updated_at;
      // A slow device clock: stamp the change after the version it was made on, or guard() would refuse it.
      if (time(row.updated_at) <= time(server.updated_at)) row.updated_at = new Date(Math.floor(time(server.updated_at) / 1000) + 1).toISOString();
    }
    return row;
  }

  // One id, both sides: { row, clash (or null) }.
  function mergeRow(local, server, opts) {
    opts = opts || {};
    function result(row, clash) { return { row: row, clash: clash || null }; }
    if (!unsent(local)) return result(takeServer(local, server));
    var diff = differences(local, server, opts.fields);
    if (!diff.length) return result(takeServer(local, server));              // already there
    if (!server.updated_at) return result(keepDevice(local, server));
    // Without base_at (a row from before it was kept), only a database time later than the change here shows it.
    var changedThere = local.base_at ? time(server.updated_at) !== time(local.base_at) : time(server.updated_at) > time(local.updated_at);
    if (!changedThere) return result(keepDevice(local, server));
    var device = time(local.updated_at) > time(server.updated_at);
    return result(device ? keepDevice(local, server) : takeServer(local, server), {
      id: local.id, name: (device ? local.name : server.name) || local.name || '', at: opts.at || new Date().toISOString(),
      winner: device ? 'device' : 'database', device_at: local.updated_at || null, database_at: server.updated_at,
      kept: only(device ? local : server, diff), lost: only(device ? server : local, diff)
    });
  }

  /* merge(local, pulled, opts) -> { rows, clashes }
   *   local    the device's rows; pulled: the database's rows. Neither is altered.
   *   opts     { partial: true    pulled is not the whole table (the limit was hit): keep local rows it lacks
   *              fields: [...]    columns to compare; default: those of each pulled row
   *              at: isoString    the time written on clashes; default now }
   *   rows     pulled rows in their order (merged where the device has them), then device-only rows that
   *            are unsent. A row the database no longer has is dropped unless it is unsent (or partial). */
  function merge(local, pulled, opts) {
    opts = opts || {};
    var mine = {}, seen = {}, rows = [], clashes = [];
    (local || []).forEach(function (r) { if (r.id) mine[r.id] = r; });
    (pulled || []).forEach(function (server) {
      var here = mine[server.id];
      seen[server.id] = true;
      if (!here) { rows.push(takeServer({}, server)); return; }
      var m = mergeRow(here, server, opts);
      rows.push(m.row);
      if (m.clash) clashes.push(m.clash);
    });
    (local || []).forEach(function (r) {
      if (!(r.id && seen[r.id]) && (opts.partial || unsent(r))) rows.push(r);
    });
    return { rows: rows, clashes: clashes };
  }

  // PostgREST filter for a patch that must not overwrite a later change.
  function guard(row) {
    return 'id=eq.' + encodeURIComponent(row.id) + (row.updated_at ? '&updated_at=lte.' + encodeURIComponent(row.updated_at) : '');
  }

  /* afterMiss(row, server, opts) — the guarded patch matched nothing. server is the database's row fetched
   * by id, or null. Returns { action, row, clash }; put row in place of the old one and log any clash.
   *   'retry'   the device's change still stands: patch again with guard(row) (row.updated_at may be new)
   *   'take'    the database's copy is later: row is it, nothing to send
   *   'insert'  the database has no such row (never arrived, or deleted there): send row as a new one */
  function afterMiss(row, server, opts) {
    if (!server) return { action: 'insert', row: Object.assign({}, row, { synced: false, dirty: true, base_at: null }), clash: null };
    var m = mergeRow(row, server, opts);
    return { action: m.row.dirty ? 'retry' : 'take', row: m.row, clash: m.clash };
  }

  // The database accepted the version stamped `stamp`. Changed again meanwhile: it stays unsent. Alters row.
  function sent(row, stamp) {
    row.synced = true;
    if (stamp) row.base_at = stamp;
    if (row.updated_at === stamp) row.dirty = false;
    return row;
  }

  var api = { merge: merge, afterMiss: afterMiss, guard: guard, sent: sent, time: time };
  root.WTCMerge = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
