/* What to Make — sync with the family database. The device copy is always written first; this file sends what
 * is not on the server yet and pulls what is.
 *
 * The latest change wins (js/merge.js). A pull merges; a push patches only a row the database has not changed
 * since this device last saw it, and otherwise merges first. Where both sides changed a line, a clash is kept
 * on the device (the last 100) and shown in Settings.
 * Pull and push take turns: a merge never runs while a push is in flight.
 * Places go up before items (items refer to them); a removed place is deleted after its items have moved. */
(function (root) {
  'use strict';
  var WTC = root.WTC, DB = root.WTCDb, U = root.WTCUtil, M = root.WTCMerge, S = root.WTCStock, state = WTC.state;
  var ITEM_FIELDS = ['id', 'name', 'kind', 'category', 'subcategory', 'quality', 'quantity', 'unit', 'servings_left',
    'expires_on', 'freshness', 'stored_location', 'purchase_cost', 'notes', 'status', 'source', 'raw_text',
    'purchased_on', 'counted_on', 'daily_rate', 'fav', 'reviewed_on', 'updated_at', 'stamped_on', 'fridge_days', 'tracking',
    'storage_id', 'shelf', 'position', 'shape', 'size_label', 'full_quantity', 'keep_quantity', 'decay_curve'];
  var PLACE_FIELDS = ['id', 'name', 'type', 'shelves', 'sort', 'updated_at'];
  var SHOP_FIELDS = ['id', 'name', 'quantity', 'unit', 'source', 'ticked', 'created_at'];
  var LIMIT = 2000, KEPT_CLASHES = 100;
  var timer = null, again = false, changed = false, lastPull = 0;
  var lane = Promise.resolve();

  function inLane(fn) {
    var run = lane.then(fn);
    lane = run.then(function () {}, function () {});
    return run;
  }

  function pick(row, fields) {
    var out = {};
    fields.forEach(function (k) { if (row[k] !== undefined) out[k] = row[k]; });
    return out;
  }
  function isDirty(r) { return r.dirty; }
  function isUnsent(r) { return !r.synced; }
  function isWaiting(r) { return !r.synced || r.dirty; }    // a note new here, or ticked off here
  function each(list, fn) { return list.reduce(function (p, r) { return p.then(function () { return fn(r); }); }, Promise.resolve()); }
  // Put the merged copy into the row itself, so whoever holds the row keeps seeing it.
  function become(row, next) {
    Object.keys(next).forEach(function (k) { row[k] = next[k]; });
    if (!next.removed) delete row.removed;
    changed = true;
  }

  function setStatus(extra) {
    var s = DB.session();
    var unsent = state.items.concat(state.shopping, state.storage).filter(isDirty).length +
      state.checks.concat(state.transcripts).filter(isUnsent).length + state.notes.filter(isWaiting).length;
    var tail = extra || (unsent ? unsent + ' not sent yet' : '');
    WTC.$('statusPill').textContent = s ? 'signed in: ' + s.email + (tail ? ' · ' + tail : '') :
      DB.lapsed() ? 'Sign in again ›' : 'this device only';
  }

  // ---- the clash log, newest first ----
  function logClashes(table, clashes) {
    var list = (clashes || []).filter(Boolean);
    if (!list.length) return;
    list.forEach(function (c) { c.table = table; });
    var log = root.WTCStore.readList(WTC.KEY.clashes, WTC.reportError);
    WTC.write(WTC.KEY.clashes, list.reverse().concat(log).slice(0, KEPT_CLASHES));
    WTC.emit('clashes');
  }

  // Items here that point to a place now known under another id.
  function moveRefs(from, to) {
    state.items.forEach(function (it) { if (it.storage_id === from) it.storage_id = to; });
  }

  // ---- pull ----
  function mergeInto(list, rows, table, partial) {
    var r = M.merge(list, rows, { partial: partial });
    WTC.refill(list, r.rows);
    logClashes(table, r.clashes);
  }
  function pullPlaces() {
    return DB.select('wtc_storage', 'select=' + PLACE_FIELDS.join(',') + ',created_at&order=sort.asc').then(function (res) {
      var before = state.storage.slice();
      mergeInto(state.storage, res.data || [], 'storage');
      // A starting place the database already had under another id: the same name is the same place.
      before.forEach(function (old) {
        if (state.storage.some(function (p) { return p.id === old.id; })) return;
        var same = state.storage.filter(function (p) { return String(p.name).toLowerCase() === String(old.name).toLowerCase(); })[0];
        if (same) moveRefs(old.id, same.id);
      });
    });
  }
  function pullItems() {
    return DB.select('wtc_items', 'select=' + ITEM_FIELDS.join(',') + ',created_at&order=updated_at.desc&limit=' + LIMIT).then(function (res) {
      var rows = res.data || [];
      mergeInto(state.items, rows, 'items', rows.length >= LIMIT);
    });
  }
  // The ledger is shared, so usage is learned from everyone's check-ins, not only this device's.
  function pullChecks() {
    return DB.select('wtc_checkins', 'select=id,item_id,action,quantity_used,note,at&order=at.desc&limit=2000').then(function (res) {
      var there = {};
      var rows = (res.data || []).map(function (c) { c.synced = true; there[c.id] = true; return c; });
      // One sent whose answer was lost is still marked unsent here: it must not count twice.
      WTC.refill(state.checks, rows.concat(state.checks.filter(function (c) { return !c.synced && !there[c.id]; })));
    });
  }
  function pullShopping() {
    return DB.select('wtc_shopping', 'select=' + SHOP_FIELDS.join(',') + '&order=created_at.asc')
      .then(function (res) { mergeInto(state.shopping, res.data || [], 'shopping'); });
  }
  function pullNotes() {
    return DB.select('wtc_notes', 'select=id,text,status,page,version,noted_at&order=noted_at.asc').then(function (res) {
      var mine = {};    // changed here and not sent yet: this copy stays
      state.notes.filter(isWaiting).forEach(function (n) { mine[n.id] = n; });
      var rows = (res.data || []).map(function (r) {
        var here = mine[r.id];
        delete mine[r.id];
        return here || { id: r.id, at: r.noted_at, status: r.status, text: r.text, where: r.page, version: r.version, synced: true };
      });
      WTC.refill(state.notes, rows.concat(state.notes.filter(function (n) { return mine[n.id]; })));
      WTC.emit('notes');
    });
  }
  // The food list is edited on foods.html; here it is only read.
  function pullFoods() {
    return DB.select('wtc_foods', 'select=id,name,location,kind,category,fridge_days,notes&order=name.asc').then(function (res) {
      var edited = state.foods.filter(isDirty), mine = {};    // changed on foods.html and not sent from there yet
      edited.forEach(function (f) { if (f.id) mine[f.id] = true; });
      WTC.refill(state.foods, edited.concat((res.data || []).filter(function (f) { return !mine[f.id]; })
        .map(function (f) { return Object.assign(f, { synced: true, dirty: false }); })));
      WTC.write(WTC.KEY.foods, state.foods);
    });
  }
  function doPull() {
    function optional(name, fn) { return function () { return fn().catch(function (e) { WTC.reportError(name + ': ' + DB.explain(e)); }); }; }
    return optional('Places', pullPlaces)()
      .then(pullItems)
      .then(optional('Check-ins', pullChecks)).then(optional('Shopping list', pullShopping))
      .then(optional('Notes', pullNotes)).then(optional('Food list', pullFoods))
      .then(function () { lastPull = Date.now(); WTC.saveLocal(); WTC.emit('pantry'); });
  }
  function pull() { return inLane(doPull); }

  // ---- push ----
  function insertRow(table, row, fields) {
    var stamp = row.updated_at;
    return DB.upsert(table, [pick(row, fields)]).then(function () { M.sent(row, stamp); if (row.dirty) again = true; });
  }
  // Patch a row the database has, without overwriting a change made there. Nothing matched: look, merge, go on.
  function patchRow(table, row, fields, retried) {
    var stamp = row.updated_at;
    var filter = M.guard(row) + (row.base_at ? '&updated_at=eq.' + encodeURIComponent(row.base_at) : '');
    return DB.patch(table, filter, pick(row, fields)).then(function (res) {
      // Changed again while it was being sent: it stays dirty, so the newer version goes next.
      if (res.data && res.data.length) { M.sent(row, stamp); if (row.dirty) again = true; return null; }
      return DB.select(table, 'select=' + fields.join(',') + '&id=eq.' + encodeURIComponent(row.id)).then(function (found) {
        var m = M.afterMiss(row, (found.data || [])[0] || null);
        become(row, m.row);
        logClashes(table === 'wtc_items' ? 'items' : 'storage', [m.clash]);
        if (m.action === 'insert') return insertRow(table, row, fields);
        if (m.action === 'retry' && !retried) return patchRow(table, row, fields, true);
        return null;    // 'take': nothing to send. A second miss: next time.
      });
    });
  }

  function isDuplicate(e) { return e.status === 409 || /duplicate key/i.test(e.message || ''); }
  function dropCopies(list, row) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i] !== row && list[i].id === row.id && !list[i].dirty) list.splice(i, 1);
  }
  // Two places may not share a name. Taken by another device: that one is the place meant.
  function pushPlace(p) {
    return patchRow('wtc_storage', p, PLACE_FIELDS).catch(function (e) {
      if (!isDuplicate(e)) throw e;
      var name = String(p.name).replace(/\*/g, '').replace(/[\\%_]/g, '\\$&');
      return DB.select('wtc_storage', 'select=' + PLACE_FIELDS.join(',') + '&name=ilike.' + encodeURIComponent(name)).then(function (res) {
        var other = (res.data || []).filter(function (o) { return o.id !== p.id; })[0];
        if (!other) throw e;
        var gone = state.storage.filter(function (x) { return x.id === other.id && x.removed; })[0];
        if (gone) return dropPlace(gone).then(function () { return patchRow('wtc_storage', p, PLACE_FIELDS); });
        return DB.select('wtc_storage', 'select=' + PLACE_FIELDS.join(',') + '&id=eq.' + encodeURIComponent(p.id)).then(function (mine) {
          var there = (mine.data || [])[0], was = pick(p, ['name']);
          if (!there) moveRefs(p.id, other.id);
          var take = there || other;
          become(p, Object.assign({}, take, { synced: true, dirty: false, base_at: take.updated_at }));
          dropCopies(state.storage, p);
          if (there) logClashes('storage', [{ id: p.id, name: there.name, at: WTC.nowIso(), winner: 'database', device_at: null,
            database_at: there.updated_at, kept: pick(there, ['name']), lost: was }]);
        });
      });
    });
  }
  function dropPlace(p) {
    return DB.remove('wtc_storage', M.guard(p)).then(function () {
      return DB.select('wtc_storage', 'select=' + PLACE_FIELDS.join(',') + '&id=eq.' + encodeURIComponent(p.id));
    }).then(function (res) {
      var there = (res.data || [])[0];
      if (!there) { state.storage.splice(state.storage.indexOf(p), 1); return; }
      // Changed there after it was removed here: the later change wins, and the place comes back.
      var clash = { id: p.id, name: there.name, at: WTC.nowIso(), winner: 'database', device_at: p.updated_at || null,
        database_at: there.updated_at, kept: pick(there, ['name']), lost: { removed: true } };
      become(p, Object.assign({}, there, { synced: true, dirty: false, base_at: there.updated_at }));
      logClashes('storage', [clash]);
    });
  }

  function pushItem(it) {
    function useId(id) {
      if (id === it.id) return;
      state.checks.forEach(function (c) { if (c.item_id === it.id) c.item_id = id; });
      it.id = id;
      dropCopies(state.items, it);
    }
    function patch() { return patchRow('wtc_items', it, ITEM_FIELDS); }
    function insert() {
      if (!U.isUuid(it.id)) useId(U.newUuid());
      return insertRow('wtc_items', it, ITEM_FIELDS);
    }
    function send() {
      if (it.synced && U.isUuid(it.id)) return patch();
      if (it.status !== 'in_stock') return insert();
      // Same rule as on the device: same name, expiry and place is one line on the server. A line with no
      // storage_id (every line from before the shelves) is in the default place for its stored_location.
      var name = String(it.name).replace(/\*/g, '').replace(/[\\%_]/g, '\\$&');
      return DB.select('wtc_items', 'select=id,storage_id,stored_location&status=eq.in_stock&stored_location=eq.' + encodeURIComponent(it.stored_location) +
        '&expires_on=' + (it.expires_on ? 'eq.' + it.expires_on : 'is.null') + '&name=ilike.' + encodeURIComponent(name)).then(function (res) {
        var rows = res.data || [], places = WTC.places();
        function spot(r) { var p = S.storageOf(r, places); return p ? p.id : ''; }
        var hit = rows.filter(function (r) { return (r.storage_id || null) === (it.storage_id || null); })[0] ||
          rows.filter(function (r) { return spot(r) === spot(it); })[0];
        if (!hit) return insert();
        useId(hit.id);
        return patch();
      });
    }
    // Its place was removed on another device: the database refuses it, so it goes to the default place.
    return send().catch(function (e) {
      if (!/foreign key/i.test(e.message || '') || !it.storage_id ||
        state.storage.some(function (p) { return p.id === it.storage_id; })) throw e;
      it.storage_id = null;
      return send();
    });
  }
  function pushShopping(r) {
    if (r.removed) {
      return DB.remove('wtc_shopping', 'id=eq.' + r.id).then(function () { state.shopping.splice(state.shopping.indexOf(r), 1); });
    }
    var stamp = r.updated_at;
    return DB.upsert('wtc_shopping', [pick(r, SHOP_FIELDS)]).then(function () { if (r.updated_at === stamp) r.dirty = false; else again = true; });
  }
  // Append-only rows. Each keeps its own id, so sending one twice never makes a second row.
  function pushOnce(table, r, body) {
    if (!U.isUuid(r.id)) r.id = U.newUuid();   // rows typed before the device used database ids
    body.id = r.id;
    return DB.upsert(table, [body], true).then(function () { r.synced = true; });
  }
  function pushCheck(c) {
    var item = WTC.find(c.item_id);
    if (!item || !item.synced) return null;    // its item is not on the server yet: next time
    return pushOnce('wtc_checkins', c, { item_id: item.id, action: c.action, quantity_used: c.quantity_used == null ? null : c.quantity_used,
      note: c.note || (c.member ? 'by ' + c.member : ''), at: c.at });
  }
  function pushTranscript(t) {
    return pushOnce('wtc_transcripts', t, { text: t.text, method: t.method, parsed_count: t.parsed_count, at: t.at });
  }
  // A note's words never change once sent; only whether it is done.
  function pushNote(n) {
    var status = n.status;
    function sent() { if (n.status === status) n.dirty = false; else again = true; }
    if (n.synced) return DB.patch('wtc_notes', 'id=eq.' + n.id, { status: status }).then(sent);
    return pushOnce('wtc_notes', n, { text: n.text, page: n.where, version: n.version, noted_at: n.at, status: status }).then(sent);
  }

  function doPush() {
    if (!DB.session()) return null;
    again = false;
    changed = false;
    setStatus('syncing…');
    var failed = 0;
    // One refused row never blocks the others; no connection stops the run, and everything waits here.
    function attempt(fn) {
      return function (row) {
        return Promise.resolve(fn(row)).catch(function (e) {
          if (!e.status || e.status === 401) throw e;
          failed++;
          WTC.reportError('Sync' + (row.name ? ' “' + row.name + '”' : '') + ': ' + DB.explain(e));
        });
      };
    }
    function send(rows, fn) { return function () { return each(rows(), attempt(fn)); }; }
    return send(function () { return state.storage.filter(function (p) { return p.dirty && !p.removed; }); }, pushPlace)()
      .then(send(function () { return state.items.filter(isDirty); }, pushItem))
      .then(send(function () { return state.checks.filter(isUnsent); }, pushCheck))
      .then(send(function () { return state.shopping.filter(isDirty); }, pushShopping))
      .then(send(function () { return state.transcripts.filter(isUnsent); }, pushTranscript))
      .then(send(function () { return state.notes.filter(isWaiting); }, pushNote))
      .then(send(function () { return state.storage.filter(function (p) { return p.dirty && p.removed; }); }, dropPlace))
      .then(function () { setStatus(failed ? failed + ' not sent, see Show errors' : 'synced ' + new Date().toLocaleTimeString()); },
        function (e) { again = false; setStatus('not synced'); WTC.reportError('Sync: ' + DB.explain(e)); })
      .then(function () { WTC.saveLocal(); if (changed) WTC.emit('pantry'); if (again) queue(); });
  }
  function push() {
    if (!DB.session()) return Promise.resolve();
    return inLane(doPush);
  }
  function queue() {
    if (!DB.session()) return;
    clearTimeout(timer);
    timer = setTimeout(push, 400);
  }
  function start() { return pull().then(push); }
  // A page left open (a tablet on the wall) looks again when someone comes back to it.
  function refresh() {
    if (!DB.session() || !lastPull || Date.now() - lastPull < 120000) return Promise.resolve();
    lastPull = Date.now();
    return start();
  }

  WTC.sync = { setStatus: setStatus, push: push, queue: queue, start: start, refresh: refresh };
})(window);
