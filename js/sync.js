/* What to Make — sync with the family database. The device copy is always written first; this file
 * sends what is not on the server yet and pulls what is. Rows not sent yet always win over pulled ones. */
(function (root) {
  'use strict';
  var WTC = root.WTC, DB = root.WTCDb, U = root.WTCUtil, state = WTC.state;
  var ITEM_FIELDS = ['id', 'name', 'kind', 'category', 'subcategory', 'quality', 'quantity', 'unit', 'servings_left',
    'expires_on', 'freshness', 'stored_location', 'purchase_cost', 'notes', 'status', 'source', 'raw_text',
    'purchased_on', 'counted_on', 'daily_rate', 'fav', 'reviewed_on', 'updated_at', 'stamped_on', 'fridge_days', 'tracking'];
  var SHOP_FIELDS = ['id', 'name', 'quantity', 'unit', 'source', 'ticked', 'created_at'];
  var timer = null, syncing = false, again = false;

  function pick(row, fields) {
    var out = {};
    fields.forEach(function (k) { if (row[k] !== undefined) out[k] = row[k]; });
    return out;
  }
  function isDirty(r) { return r.dirty; }
  function isUnsent(r) { return !r.synced; }
  function each(list, fn) { return list.reduce(function (p, r) { return p.then(function () { return fn(r); }); }, Promise.resolve()); }

  function setStatus(extra) {
    var s = DB.session();
    var unsent = state.items.concat(state.shopping).filter(isDirty).length +
      state.checks.concat(state.transcripts, state.notes).filter(isUnsent).length;
    var tail = extra || (unsent ? unsent + ' not sent yet' : '');
    WTC.$('statusPill').textContent = s ? 'signed in: ' + s.email + (tail ? ' · ' + tail : '') : 'this device only';
  }

  // ---- pull ----
  function mergeRemote(list, rows) {
    var keep = list.filter(isDirty), mine = {};
    keep.forEach(function (r) { if (r.id) mine[r.id] = true; });
    WTC.refill(list, keep.concat(rows.filter(function (r) { return !mine[r.id]; })
      .map(function (r) { return Object.assign(r, { synced: true, dirty: false }); })));
  }
  function pullItems() {
    return DB.select('wtc_items', 'select=' + ITEM_FIELDS.join(',') + ',created_at&order=updated_at.desc&limit=2000')
      .then(function (res) { mergeRemote(state.items, res.data || []); });
  }
  // The ledger is shared, so usage is learned from everyone's check-ins, not only this device's.
  function pullChecks() {
    return DB.select('wtc_checkins', 'select=id,item_id,action,quantity_used,note,at&order=at.desc&limit=2000').then(function (res) {
      WTC.refill(state.checks, (res.data || []).map(function (c) { c.synced = true; return c; }).concat(state.checks.filter(isUnsent)));
    });
  }
  function pullShopping() {
    return DB.select('wtc_shopping', 'select=' + SHOP_FIELDS.join(',') + '&order=created_at.asc')
      .then(function (res) { mergeRemote(state.shopping, res.data || []); });
  }
  function pullNotes() {
    return DB.select('wtc_notes', 'select=id,text,status,page,version,noted_at&order=noted_at.asc').then(function (res) {
      WTC.refill(state.notes, (res.data || []).map(function (r) {
        return { id: r.id, at: r.noted_at, status: r.status, text: r.text, where: r.page, version: r.version, synced: true };
      }).concat(state.notes.filter(isUnsent)));
      WTC.emit('notes');
    });
  }
  // The food list is edited on foods.html; here it is only read.
  function pullFoods() {
    return DB.select('wtc_foods', 'select=id,name,location,kind,category,fridge_days,notes&order=name.asc').then(function (res) {
      mergeRemote(state.foods, res.data || []);
      WTC.write(WTC.KEY.foods, state.foods);
    });
  }
  function pull() {
    function optional(name, fn) { return function () { return fn().catch(function (e) { WTC.reportError(name + ': ' + DB.explain(e)); }); }; }
    return pullItems()
      .then(optional('Check-ins', pullChecks)).then(optional('Shopping list', pullShopping))
      .then(optional('Notes', pullNotes)).then(optional('Food list', pullFoods))
      .then(function () { WTC.saveLocal(); WTC.emit('pantry'); });
  }

  // ---- push ----
  function pushItem(it) {
    var stamp = it.updated_at;
    // Changed again while it was being sent: stay dirty, so the newer version goes next.
    function sent() { it.synced = true; if (it.updated_at === stamp) it.dirty = false; else again = true; }
    function useId(id) {
      if (id === it.id) return;
      state.checks.forEach(function (c) { if (c.item_id === it.id) c.item_id = id; });
      it.id = id;
    }
    function patch() { return DB.patch('wtc_items', 'id=eq.' + it.id, pick(it, ITEM_FIELDS)).then(sent); }
    function insert() {
      if (!U.isUuid(it.id)) useId(U.newUuid());
      return DB.upsert('wtc_items', [pick(it, ITEM_FIELDS)]).then(sent);
    }
    if (it.synced && U.isUuid(it.id)) return patch();
    if (it.status !== 'in_stock') return insert();
    // Same rule as on the device: same name, expiry and place overwrites the line on the server.
    var name = String(it.name).replace(/\*/g, '').replace(/[\\%_]/g, '\\$&');
    return DB.select('wtc_items', 'select=id&status=eq.in_stock&stored_location=eq.' + encodeURIComponent(it.stored_location) +
      '&expires_on=' + (it.expires_on ? 'eq.' + it.expires_on : 'is.null') + '&name=ilike.' + encodeURIComponent(name)).then(function (res) {
      var hit = (res.data || [])[0];
      if (!hit) return insert();
      useId(hit.id);
      return patch();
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
  function pushNote(n) {
    return pushOnce('wtc_notes', n, { text: n.text, page: n.where, version: n.version, noted_at: n.at, status: n.status });
  }

  function push() {
    if (!DB.session()) return Promise.resolve();
    if (syncing) { again = true; return Promise.resolve(); }
    syncing = true; again = false;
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
    return each(state.items.filter(isDirty), attempt(pushItem))
      .then(function () { return each(state.checks.filter(isUnsent), attempt(pushCheck)); })
      .then(function () { return each(state.shopping.filter(isDirty), attempt(pushShopping)); })
      .then(function () { return each(state.transcripts.filter(isUnsent), attempt(pushTranscript)); })
      .then(function () { return each(state.notes.filter(isUnsent), attempt(pushNote)); })
      .then(function () { setStatus(failed ? failed + ' not sent, see Show errors' : 'synced ' + new Date().toLocaleTimeString()); },
        function (e) { again = false; setStatus('not synced'); WTC.reportError('Sync: ' + DB.explain(e)); })
      .then(function () { syncing = false; WTC.saveLocal(); if (again) queue(); });
  }
  function queue() {
    if (!DB.session()) return;
    clearTimeout(timer);
    timer = setTimeout(push, 400);
  }

  WTC.sync = { setStatus: setStatus, push: push, queue: queue, start: function () { return pull().then(push); } };
})(window);
