/* What to Make — List: every line as a table, and typing or pasting rows.
 * The top half is pure (the lines, their order, what typed rows would save, saving them) and runs in Node
 * (tests/list.test.js); the bottom half draws #listRoot. Nothing is saved until "Save" is tapped.
 * The hooks used are listed at the top of js/shelves.js. */
(function (root) {
  'use strict';
  var inNode = typeof module !== 'undefined' && module.exports;
  var S = root.WTCStock || (inNode ? require('./stock.js') : null);
  var Parse = root.WTCParse || (inNode ? require('./parse.js') : null);
  var M = root.WTCMerge || (inNode ? require('./merge.js') : null);

  // The shelves a new place gets when none is named: the same as "Add a place" (js/shelves.js).
  var NEW_SHELVES = {
    fridge: ['Door', 'Top shelf', 'Middle shelf', 'Bottom shelf', 'Crisper drawer'], freezer: ['Top drawer', 'Middle drawer', 'Bottom drawer'],
    pantry: ['Top shelf', 'Middle shelf', 'Bottom shelf'], cabinet: ['Top shelf', 'Bottom shelf'], closet: ['Top shelf', 'Middle shelf', 'Bottom shelf'],
    rack: ['Top shelf', 'Bottom shelf'], drawer: ['Top drawer', 'Middle drawer', 'Bottom drawer'], box: ['Inside'], attic: ['Shelf', 'Floor'], shed: ['Shelf', 'Floor']
  };
  function shelvesOf(p) { return p && Array.isArray(p.shelves) && p.shelves.length ? p.shelves.map(String) : ['Shelf']; }
  function foodType(type) { return type === 'fridge' || type === 'freezer' || type === 'pantry'; }
  function firstShelf(p) {
    var names = shelvesOf(p), i;
    for (i = 0; i < names.length; i++) if (!(p.type === 'fridge' && /^\s*door\b/i.test(names[i]))) return i;
    return 0;
  }
  // "top" is "Top shelf" or "Top drawer", so that a short name does not make a second shelf.
  function shelfIndex(names, typed) {
    var want = [S.norm(typed), S.norm(typed + ' shelf'), S.norm(typed + ' drawer')], i, j;
    for (i = 0; i < want.length; i++) for (j = 0; j < names.length; j++) if (S.norm(names[j]) === want[i]) return j;
    return -1;
  }
  function kindWord(kind) { return kind === 'supply' || kind === 'tool' || kind === 'space' ? kind : 'food'; }
  function blank(row) {
    return !S.norm(row.name) && !String(row.quantity || '').trim() && !String(row.unit || '').trim() &&
      (row.touched === false || (!S.norm(row.place) && !S.norm(row.shelf)));
  }

  // ---- the lines of the table: what the shelves show ----
  // In stock, and one outline per thing that ran out. The same rule as outlines() in js/shelves.js (a test compares).
  function tableLines(items, checks, now) {
    now = now || S.today();
    var here = {}, last = {}, ended = {};
    S.inStock(items).forEach(function (it) { here[S.norm(it.name)] = true; });
    items.forEach(function (it) {
      var k = S.norm(it.name);
      if (it.status === 'in_stock' || !S.isConsumable(it) || here[k]) return;
      if (!last[k] || M.time(it.updated_at) > M.time(last[k].updated_at)) last[k] = it;
    });
    checks.forEach(function (c) { if (!ended[c.item_id] || String(c.at) > ended[c.item_id]) ended[c.item_id] = String(c.at); });
    return S.inStock(items).concat(Object.keys(last).map(function (k) { return last[k]; }).filter(function (it) {
      if (it.keep_quantity != null) return it.keep_quantity > 0;
      var at = S.parseDay(ended[it.id] || it.updated_at);
      return it.status !== 'tossed' && !!at && S.daysBetween(at, now) <= S.RULES.windowDays;
    }));
  }

  /* plan(rows, ctx) -> what the typed rows would save. Nothing is altered.
   *   rows  [{ name, quantity, unit, place, shelf (all text), kind ('' = guess), touched (false: place and
   *         shelf were only copied down from the row above) }]
   *   ctx   { places: wtc_storage rows in order, items, placeIdOf(item), shelfOf(item, place), types: { name: type } }
   * returns { places: [{ key, name, type, shelves }]            new places
   *           shelves: [{ id, name, names }]                    new shelves on places that are there
   *           lines: [{ row, action: 'add' | 'update' | 'same' | 'bad', name, why, ... }]
   *           changes: how many things Save would do } */
  function plan(rows, ctx) {
    var out = { places: [], shelves: [], lines: [], changes: 0 };
    var made = {}, added = {}, taken = {};
    function byId(id) { return ctx.places.filter(function (p) { return p.id === id; })[0] || null; }
    function placeKey(p) { return p ? p.id || 'new:' + p.key : 'unsorted'; }
    function placeNamed(name) {
      var key = S.norm(name), hit = ctx.places.filter(function (p) { return S.norm(p.name) === key; })[0];
      if (hit) return hit;
      if (!made[key]) {
        made[key] = { key: key, name: name, type: (ctx.types && ctx.types[key]) || Parse.guessType(name), shelves: [] };
        out.places.push(made[key]);
      }
      return made[key];
    }
    function namesOf(p) { return p.key ? p.shelves : shelvesOf(p).concat(added[p.id] ? added[p.id].names : []); }
    // The shelf of that name, made (at the bottom) if the place has none.
    function shelfOn(p, typed) {
      var i = shelfIndex(namesOf(p), typed);
      if (i !== -1) return i;
      if (p.key) return p.shelves.push(typed) - 1;
      if (!added[p.id]) { added[p.id] = { id: p.id, name: p.name, names: [] }; out.shelves.push(added[p.id]); }
      added[p.id].names.push(typed);
      return namesOf(p).length - 1;
    }

    rows.forEach(function (r, i) {
      var name = String(r.name || '').replace(/\s+/g, ' ').trim(), unit = String(r.unit || '').trim();
      var placeName = String(r.place || '').replace(/\s+/g, ' ').trim(), shelfName = String(r.shelf || '').replace(/\s+/g, ' ').trim();
      var qty = Parse.amountOf(r.quantity);
      function bad(why) { out.lines.push({ row: i, action: 'bad', name: name, why: why }); }
      if (blank(r)) return;
      if (qty !== null && !(qty >= 0)) return bad('“How many” must be a number, or blank.');
      if (!name && (qty !== null || unit)) return bad('Give it a name.');
      var unsorted = S.norm(placeName) === 'unsorted';
      if (unsorted) placeName = '';
      if (placeName.length > 60) return bad('That place name is too long (60 letters at most).');
      var place = placeName ? placeNamed(placeName) : null;
      if (!name) {   // an empty place or shelf
        if (place) { if (shelfName) shelfOn(place, shelfName); } else if (shelfName) bad('Choose a place for that shelf.');
        return;
      }

      var here = S.inStock(ctx.items).filter(function (it) { return S.norm(it.name) === S.norm(name); });
      var there = !place && !unsorted ? here : here.filter(function (it) { return !!(unsorted || place.id) && ctx.placeIdOf(it) === (unsorted ? 'unsorted' : place.id); });
      if (!place && !unsorted) {
        var spots = [];
        there.forEach(function (it) { var p = byId(ctx.placeIdOf(it)), n = p ? p.name : 'Unsorted'; if (spots.indexOf(n) === -1) spots.push(n); });
        if (spots.length > 1) return bad('It is in ' + spots.join(' and ') + '. Choose the place.');
      }
      var target = there.filter(function (it) { return !it.expires_on; })[0] || (there.length === 1 ? there[0] : null);
      if (!target && there.length > 1) return bad('There are several here with different dates. Change them on the shelf.');

      var previous = target || Parse.previousLine(name, ctx.items);
      var at = target ? byId(ctx.placeIdOf(target)) : place || (!unsorted && previous ? byId(ctx.placeIdOf(previous)) : null);

      // what kind of thing: picked by hand, else as before, else by its name, else by where it goes
      var said = Parse.parseLine(name) || { kind: 'dry', category: '', stored_location: 'pantry' };
      var word = Parse.classify(name);
      var kind = r.kind || (previous && kindWord(previous.kind)) ||
        (word || said.kind === 'space' ? word || 'space' : !at || foodType(at.type) || said.kind === 'wet' ? 'food' : 'supply');

      if (!target && !at && !unsorted) {
        var guessed = Parse.guessStorage(name, kind, said.stored_location === 'other' ? 'pantry' : said.stored_location, ctx.places);
        at = byId(guessed);
      }
      var key = S.norm(name) + '|' + (target ? ctx.placeIdOf(target) : placeKey(at));
      if (taken[key]) return bad('Row ' + taken[key] + ' already has this thing in this place. Put them in one row.');
      if (shelfName && !at) return bad('Choose a place for that shelf.');
      taken[key] = i + 1;

      var line = { row: i, name: name, kind: kind };
      if (target) {
        var shelfNow = at ? ctx.shelfOf(target, at) : 0;
        line.action = 'update';
        line.id = target.id;
        line.name = target.name;
        line.kind = kindWord(target.kind);
        line.at = at;
        line.shelf = shelfName ? shelfOn(at, shelfName) : shelfNow;
        line.move = line.shelf !== shelfNow;
        line.had = S.holding(target);
        line.hadUnit = target.unit || '';
        if (unit && !S.sameUnit(unit, target.unit)) line.unit = unit;
        if (qty !== null && (line.had === null || Math.abs(qty - line.had) > 1e-9)) line.quantity = qty;
        line.counted = S.isConsumable(target);
        if (!line.move && line.quantity === undefined && line.unit === undefined) line.action = 'same';
      } else {
        var carried = Parse.carryOver(previous, unit);
        var spot = previous && at && at.id && ctx.placeIdOf(previous) === at.id ? ctx.shelfOf(previous, at) : null;
        line.action = 'add';
        line.at = at;
        line.shelf = shelfName ? shelfOn(at, shelfName) : spot;     // null: the first shelf, once all are known
        line.spot = spot;
        line.position = previous && spot !== null ? +previous.position || 0 : null;
        line.previous = !!previous;
        var type = at ? at.type : '';
        var wet = previous && (previous.kind === 'wet' || previous.kind === 'dry') ? previous.kind === 'wet'
          : type === 'fridge' || type === 'freezer' || said.kind === 'wet';
        line.fields = Object.assign({}, carried, {
          name: name, quantity: qty, kind: kind === 'food' ? (wet ? 'wet' : 'dry') : kind,
          category: carried.category || (kind === 'food' ? said.category : ''),
          stored_location: foodType(type) ? type : !at && previous && previous.stored_location === 'kitchen' ? 'kitchen' : 'other'
        });
      }
      out.lines.push(line);
    });

    out.places.forEach(function (p) { if (!p.shelves.length) p.shelves = NEW_SHELVES[p.type].slice(); });
    out.lines.forEach(function (line) {
      if (line.action === 'bad') return;
      if (line.shelf === null) line.shelf = line.at ? firstShelf(line.at) : 0;
      line.placeName = line.at ? line.at.name : 'Unsorted';
      line.shelfName = line.at ? namesOf(line.at)[line.shelf] || '' : '';
    });
    out.changes = out.places.length + out.shelves.length +
      out.lines.filter(function (l) { return l.action === 'add' || l.action === 'update'; }).length;
    return out;
  }

  /* save(plan, env): places first, then shelves, then the lines. Amounts go through env.recount, so the ledger
   * is written as everywhere else. env: { storage, find(id), add(fields), recount(item, quantity, unit),
   * set(item, fields), touch(row), nextPosition(placeId, shelf), newId(), nowIso() } */
  function save(planned, env) {
    var done = { added: 0, changed: 0, places: planned.places.length, shelves: 0 };
    var ids = {}, next = {};
    var sort = env.storage.reduce(function (max, p) { return Math.max(max, p.sort || 0); }, 0);
    function positionOn(placeId, shelf) {
      var k = placeId + '|' + shelf;
      next[k] = next[k] === undefined ? env.nextPosition(placeId, shelf) : next[k] + 1;
      return next[k];
    }
    function idOf(at) { return at ? at.id || ids[at.key] : null; }
    planned.places.forEach(function (p) {
      sort += 10;
      ids[p.key] = env.newId();
      env.storage.push({ id: ids[p.key], name: p.name, type: p.type, shelves: p.shelves.slice(), sort: sort, synced: false, dirty: true,
        updated_at: env.nowIso() });
    });
    planned.shelves.forEach(function (s) {
      var p = env.storage.filter(function (x) { return x.id === s.id; })[0];
      if (!p) return;
      p.shelves = shelvesOf(p).concat(s.names);
      env.touch(p);
      done.shelves += s.names.length;
    });
    planned.lines.forEach(function (line) {
      if (line.action === 'bad') return;
      var placeId = idOf(line.at);
      if (line.action === 'add') {
        var position = line.position !== null && line.shelf === line.spot ? line.position : positionOn(placeId || 'unsorted', line.shelf);
        env.add(Object.assign({}, line.fields, { storage_id: placeId, shelf: line.shelf, position: position, source: 'manual' }));
        done.added++;
      } else if (line.action === 'update') {
        var it = env.find(line.id);
        if (!it) return;
        var fields = {};
        if (line.move) Object.assign(fields, { storage_id: placeId, shelf: line.shelf, position: positionOn(placeId, line.shelf) });
        if (line.quantity !== undefined || line.unit !== undefined) {
          env.recount(it, line.quantity !== undefined ? line.quantity : it.quantity, line.unit !== undefined ? line.unit : it.unit || '');
        }
        env.set(it, fields);
        done.changed++;
      }
    });
    return done;
  }

  var api = { tableLines: tableLines, plan: plan, save: save, blank: blank, NEW_SHELVES: NEW_SHELVES };
  root.WTCList = api;
  if (inNode) module.exports = api;
  if (!root.WTC || !root.document) return;

  // ==== the screen ====
  var WTC = root.WTC, SH = WTC.shelves, P = root.Sprites, U = root.WTCUtil, $ = WTC.$, esc = P.esc;
  var items = WTC.state.items, checks = WTC.state.checks;
  var ENTRY_KEY = 'wtc.entry', NEW = '__new__';
  var view = { mode: 'table', filter: 'all', query: '', sort: 'where', dir: 1 };
  var cache = null, saving = false;
  var entry = root.WTCStore.read(ENTRY_KEY, null);
  if (!entry || !Array.isArray(entry.rows)) entry = { rows: [], types: {} };
  if (!entry.types) entry.types = {};

  function newRow(from) {
    return { name: '', quantity: '', unit: '', place: from ? from.place : '', shelf: from ? from.shelf : '', kind: '',
      newPlace: false, newShelf: false, touched: false };
  }
  function keepEntry() { WTC.write(ENTRY_KEY, entry); }

  // ---- the table ----
  var FILTERS = [
    ['all', 'All', function () { return true; }],
    ['soon', 'Use soon', function (v) { return v.draw.soon; }],
    ['low', 'Low', function (v) { return v.draw.low; }],
    ['out', 'Out', function (v) { return v.draw.out; }],
    ['food', 'Food', function (v) { return S.isFood(v.item); }],
    ['supply', 'Supplies', function (v) { return v.item.kind === 'supply'; }],
    ['tool', 'Tools', function (v) { return v.item.kind === 'tool'; }]
  ];
  // What each heading sorts by. null goes last, whichever way the table is turned.
  var SORTS = {
    name: function (v) { return S.norm(v.item.name); },
    amount: function (v) {
      var d = v.draw;
      return d.out ? 0 : !d.counted ? null : d.keep ? d.count / d.keep : d.single && d.level != null ? d.level : d.count;
    },
    where: function (v) { return v.order; },
    shelf: function (v) { return S.norm(v.shelfName); },
    keep: function (v) { return v.item.keep_quantity > 0 ? +v.item.keep_quantity : null; },
    useby: function (v) { return v.draw.out ? null : S.daysLeft(v.item); }
  };
  function lines() {
    if (cache) return cache;
    var at = {}, places = WTC.places(), usage = S.usageIndex(items, checks);   // for when SH.describe passes these on; today it drops them
    places.forEach(function (p, i) { at[p.id] = i; });
    cache = tableLines(items, checks).map(function (it) {
      var v = SH.describe(it, usage, places);
      v.order = (at[v.placeId] === undefined ? 999 : at[v.placeId]) * 1e8 + v.shelf * 1e6 + (+it.position || 0);
      v.text = [it.name, it.category, it.notes, v.placeName, v.shelfName].join(' ').toLowerCase();
      return v;
    });
    return cache;
  }
  function order(a, b) {
    var key = SORTS[view.sort], x = key(a), y = key(b);
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * view.dir;
    }
    return S.norm(a.item.name).localeCompare(S.norm(b.item.name));
  }
  function heading(key, text, cls) {
    var on = view.sort === key;
    return '<th class="' + (cls || '') + '"' + (on ? ' aria-sort="' + (view.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' +
      '<button type="button" data-act="sort" data-key="' + key + '">' + text + (on ? (view.dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
  }
  function tableRow(v) {
    var it = v.item, d = v.draw, unit = String(it.unit || '').split('(')[0].trim();
    var frac = d.out || !d.counted || it.kind === 'tool' ? null : d.keep ? d.count / d.keep : d.single ? d.level : null;
    var state = d.past ? 'sh-past' : d.soon ? 'sh-soon' : d.low ? 'sh-low' : '';
    var days = d.out ? null : S.daysLeft(it);
    var showUnit = unit && d.counted && !d.out && it.kind !== 'tool' && v.amount.indexOf(unit) === -1 && v.amount.indexOf('%') === -1;
    return '<tr data-id="' + esc(it.id) + '" tabindex="0"><td class="sh-thumb">' +
      P.thumb(v.shape, { color: v.color, level: d.single ? d.level : 1, ghost: d.out }, 40) + '</td>' +
      '<td class="sh-thing"><b>' + esc(it.name) + '</b>' + (v.look.tags ? '<span class="sh-rowtags">' + v.look.tags + '</span>' : '') + '</td>' +
      '<td class="sh-how">' + esc(v.amount || 'not counted') + (showUnit ? '<small>' + esc(unit) + '</small>' : '') +
      (frac == null ? '' : '<span class="sh-bar ' + state + '"><i style="width:' + Math.round(100 * Math.max(0, Math.min(1, frac))) + '%"></i></span>') + '</td>' +
      '<td class="sh-where">' + esc(v.placeName) + (v.place ? '<small class="sh-narrow">' + esc(v.shelfName) + '</small>' : '') + '</td>' +
      '<td class="sh-wide">' + (v.place ? esc(v.shelfName) : '–') + '</td>' +
      '<td class="sh-wide">' + (it.keep_quantity > 0 ? S.round2(it.keep_quantity) : '–') + '</td>' +
      '<td class="sh-wide">' + (days == null ? '–' : days < 0 ? 'past' : days === 0 ? 'today' : days > 60 ? esc(it.expires_on) : days + (days === 1 ? ' day' : ' days')) + '</td></tr>';
  }
  function drawTable() {
    var all = lines(), q = view.query.toLowerCase();
    var found = q ? all.filter(function (v) { return v.text.indexOf(q) !== -1; }) : all;
    var filter = FILTERS.filter(function (f) { return f[0] === view.filter; })[0];
    var shown = found.filter(filter[2]).sort(order);
    $('lsFilters').innerHTML = FILTERS.map(function (f) {
      var on = f === filter;
      return '<button type="button" class="sh-chip' + (on ? ' sh-on' : '') + '" data-act="filter" data-filter="' + f[0] + '" aria-pressed="' + on + '">' +
        f[1] + ' <small>' + found.filter(f[2]).length + '</small></button>';
    }).join('');
    $('lsRows').innerHTML = shown.length ? '<table class="sh-table"><thead><tr><th class="sh-thumb"></th>' + heading('name', 'Thing') +
      heading('amount', 'Amount') + heading('where', 'Where') + heading('shelf', 'Shelf', 'sh-wide') + heading('keep', 'Keep', 'sh-wide') +
      heading('useby', 'Use by', 'sh-wide') + '</tr></thead><tbody>' + shown.map(tableRow).join('') + '</tbody></table>'
      : '<p class="empty">' + (all.length ? 'Nothing matches.' : 'Nothing recorded yet. Tap “Type or paste rows”.') + '</p>';
  }

  // ---- typing and pasting rows ----
  function planned() {
    return plan(entry.rows, { places: WTC.places(), items: items, placeIdOf: SH.placeIdOf, shelfOf: SH.shelfOf, types: entry.types });
  }
  function placeByName(name) {
    var key = S.norm(name);
    return key ? WTC.places().filter(function (p) { return S.norm(p.name) === key; })[0] || null : null;
  }
  function unique(list) {
    var seen = {};
    return list.filter(function (s) { var k = S.norm(s); if (!k || seen[k]) return false; seen[k] = true; return true; });
  }
  function option(value, text, chosen) { return '<option value="' + esc(value) + '"' + (chosen ? ' selected' : '') + '>' + esc(text) + '</option>'; }
  // Every place there is, and the new names typed in any row.
  function placeOptions(row) {
    var there = WTC.places(), now = S.norm(row.place);
    var fresh = unique(entry.rows.map(function (r) { return r.place; })).filter(function (n) { return !placeByName(n) && S.norm(n) !== 'unsorted'; });
    return option('', 'Place', !now) + there.map(function (p) { return option(p.name, p.name, S.norm(p.name) === now); }).join('') +
      fresh.map(function (n) { return option(n, n + ' (new)', S.norm(n) === now); }).join('') +
      (now === 'unsorted' ? option(row.place, 'Unsorted', true) : '') + option(NEW, '＋ New place…', false);
  }
  function shelfOptions(row) {
    var p = placeByName(row.place), now = S.norm(row.shelf), names = p ? shelvesOf(p) : [];
    var at = now ? shelfIndex(names, row.shelf) : -1;
    var fresh = unique(entry.rows.filter(function (r) { return S.norm(r.place) === S.norm(row.place); }).map(function (r) { return r.shelf; }))
      .filter(function (n) { return shelfIndex(names, n) === -1; });
    return option('', 'Shelf', !now) + names.map(function (n, i) { return option(n, n, i === at); }).join('') +
      fresh.map(function (n) { return option(n, n + (row.place ? ' (new)' : ''), S.norm(n) === now && at === -1); }).join('') +
      (row.place ? option(NEW, '＋ New shelf…', false) : '');
  }
  function textBox(key, value, label, extra, hint) {
    return '<input type="text" class="sh-e-' + key + '" data-f="' + key + '" value="' + esc(value) + '" placeholder="' + (hint || label) +
      '" aria-label="' + label + '" autocomplete="off"' + (extra || '') + '>';
  }
  function pickBox(row, key) {
    var isNew = key === 'place' ? row.newPlace : row.newShelf;
    if (isNew) return textBox(key, row[key], key === 'place' ? 'New place' : 'New shelf', key === 'place' ? ' maxlength="60"' : ' maxlength="40"');
    return '<select class="sh-e-' + key + '" data-f="' + key + '" aria-label="' + (key === 'place' ? 'Place' : 'Shelf') + '"' +
      (key === 'shelf' && !row.place && !row.shelf ? ' disabled' : '') + '>' + (key === 'place' ? placeOptions(row) : shelfOptions(row)) + '</select>';
  }
  function rowInner(row) {
    return textBox('name', row.name, 'Name') + textBox('quantity', row.quantity, 'How many', ' inputmode="decimal"', 'Qty') +
      textBox('unit', row.unit, 'Unit', ' list="units"') + pickBox(row, 'place') + pickBox(row, 'shelf') +
      '<button type="button" class="sh-e-drop" data-act="dropRow" aria-label="Remove this row">✕</button>';
  }
  function rowElements() { return Array.prototype.slice.call($('lsGrid').querySelectorAll('.sh-erow')); }
  function drawGrid() {
    while (entry.rows.length < 3) entry.rows.push(newRow(entry.rows[entry.rows.length - 1]));
    $('lsGrid').innerHTML = entry.rows.map(function (row, i) {
      return '<div class="sh-erow" data-i="' + i + '" role="group" aria-label="Row ' + (i + 1) + '">' + rowInner(row) + '</div>';
    }).join('');
  }
  function drawRow(i) {
    var el = rowElements()[i];
    if (el) el.innerHTML = rowInner(entry.rows[i]);
  }
  // Only the place and shelf are drawn again, so a tap on the name beside them is not lost.
  function drawPicks(i) {
    var el = rowElements()[i];
    if (!el) return;
    ['place', 'shelf'].forEach(function (key) {
      var old = el.querySelector('[data-f="' + key + '"]');
      if (old && old !== document.activeElement) old.outerHTML = pickBox(entry.rows[i], key);
    });
  }
  // New names typed in one row are offered in the others. The row being used is left alone.
  function refreshOptions() {
    rowElements().forEach(function (el, i) {
      if (el.contains(document.activeElement)) return;
      var row = entry.rows[i];
      var place = el.querySelector('select[data-f="place"]'), shelf = el.querySelector('select[data-f="shelf"]');
      if (place) place.innerHTML = placeOptions(row);
      if (shelf) { shelf.innerHTML = shelfOptions(row); shelf.disabled = !row.place && !row.shelf; }
    });
  }

  function typeSelect(place) {
    return '<select data-type="' + esc(place.key) + '" aria-label="What kind of place is ' + esc(place.name) + '">' +
      [['cabinet', 'Cabinet'], ['closet', 'Closet'], ['rack', 'Shelf rack'], ['drawer', 'Drawers'], ['box', 'Box'], ['attic', 'Attic'], ['shed', 'Shed'],
        ['fridge', 'Fridge'], ['freezer', 'Freezer'], ['pantry', 'Pantry']].map(function (t) { return option(t[0], t[1], t[0] === place.type); }).join('') + '</select>';
  }
  function kindSelect(line) {
    var list = [['food', 'Food'], ['supply', 'Supply'], ['tool', 'Tool, kept']];
    if (line.kind === 'space') list.push(['space', 'Space']);
    return '<select data-kind="' + line.row + '" aria-label="What is ' + esc(line.name) + '?">' +
      list.map(function (k) { return option(k[0], k[1], k[0] === line.kind); }).join('') + '</select>';
  }
  function amountWords(quantity, unit) { return quantity == null ? 'not counted' : (S.round2(quantity) + ' ' + unit).trim(); }
  function planItem(cls, label, text, sub, control) {
    return '<li class="sh-plan ' + cls + '"><div class="sh-grow"><b>' + label + '</b> ' + esc(text) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' + (control || '') + '</li>';
  }
  function whereWords(line) { return line.at ? line.placeName + ' › ' + line.shelfName : 'Unsorted'; }
  function lineHtml(line) {
    if (line.action === 'bad') return planItem('sh-plan-bad', 'Row ' + (line.row + 1) + ' will not be saved.', (line.name ? line.name + ': ' : '') + line.why);
    if (line.action === 'add') {
      var f = line.fields;
      return planItem('sh-plan-add', 'New:', line.name + (f.quantity == null ? '' : ' · ' + amountWords(f.quantity, f.unit)),
        whereWords(line) + (f.quantity == null ? ' · not counted' : ''), kindSelect(line));
    }
    if (line.action === 'same') return planItem('sh-plan-same', 'Already there:', line.name, whereWords(line) + ' · nothing to change');
    var unit = line.unit !== undefined ? line.unit : line.hadUnit;
    var what = [];
    if (line.quantity !== undefined || line.unit !== undefined) {
      what.push(amountWords(line.had, line.hadUnit) + ' → ' + amountWords(line.quantity !== undefined ? line.quantity : line.had, unit));
      if (line.quantity === 0 && line.counted) what.push('marks it used up');
      else if (line.quantity !== undefined && line.had !== null && line.quantity < line.had && line.unit === undefined) what.push('the rest counts as used');
    }
    if (line.move) what.push('moves to ' + line.shelfName);
    return planItem('sh-plan-change', 'Change:', line.name + ' · ' + what.join(' · '), whereWords(line));
  }
  function drawPlan() {
    var p = planned();
    var html = p.places.map(function (place) {
      return planItem('sh-plan-place', 'New place:', place.name, 'Shelves: ' + place.shelves.join(', '), typeSelect(place));
    }).join('') + p.shelves.map(function (s) {
      return planItem('sh-plan-place', 'New shelf' + (s.names.length > 1 ? 's' : '') + ':', s.names.join(', '), 'in ' + s.name);
    }).join('') + p.lines.map(lineHtml).join('');
    var list = $('lsPlan'), held = list.contains(document.activeElement) ? document.activeElement : null;
    list.innerHTML = html || '<li class="hint">Nothing yet.</li>';
    // A choice just made here keeps the focus through the redraw.
    ['data-kind', 'data-type'].forEach(function (attr) {
      if (!held || !held.hasAttribute(attr)) return;
      Array.prototype.forEach.call(list.querySelectorAll('select'), function (s) {
        if (s.getAttribute(attr) === held.getAttribute(attr)) s.focus();
      });
    });
    $('lsSave').disabled = !p.changes;
    $('lsSave').textContent = p.changes ? 'Save ' + p.changes + (p.changes === 1 ? ' change' : ' changes') : 'Save';
  }
  // Typed again: what was said about the last save no longer belongs.
  function entryChanged() {
    keepEntry();
    $('lsSaved').textContent = '';
    drawPlan();
  }

  // Rows nobody has used take the place and shelf of the row above, so a whole shelf is typed without repeating it.
  function follow(i) {
    var j, row;
    for (j = i + 1; j < entry.rows.length; j++) {
      row = entry.rows[j];
      if (row.touched || row.name || row.quantity || row.unit) break;
      row.place = entry.rows[i].place;
      row.shelf = entry.rows[i].shelf;
      row.newPlace = row.newShelf = false;
      drawPicks(j);
    }
  }
  function addRow(after) {
    var from = entry.rows[entry.rows.length - 1];
    entry.rows.push(newRow(from));
    var box = document.createElement('div');
    box.className = 'sh-erow';
    box.setAttribute('data-i', entry.rows.length - 1);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Row ' + entry.rows.length);
    box.innerHTML = rowInner(entry.rows[entry.rows.length - 1]);
    $('lsGrid').appendChild(box);
    if (after) box.querySelector('[data-f="name"]').focus();
    keepEntry();
  }
  // A pasted place or shelf is written the way it already is here.
  function tidy(row) {
    var p = placeByName(row.place);
    if (p) {
      row.place = p.name;
      var i = row.shelf ? shelfIndex(shelvesOf(p), row.shelf) : -1;
      if (i !== -1) row.shelf = shelvesOf(p)[i];
    }
    return row;
  }
  function paste() {
    var got = Parse.parseTable($('lsPaste').value);
    if (!got.rows.length) { $('lsPasted').textContent = 'Nothing to read. Paste some rows first.'; return; }
    var rows = got.rows.map(function (r) { return tidy(Object.assign(newRow(), r, { touched: true })); });
    entry.rows = entry.rows.filter(function (r) { return !blank(r); }).concat(rows);
    $('lsPaste').value = '';
    $('lsPasted').textContent = rows.length + (rows.length === 1 ? ' row' : ' rows') + ' put into the table' +
      (got.header ? ', using your headings' : '') + (got.extra ? '. Columns past the fifth were left out' : '') + '. Check below, then save.';
    drawGrid();
    entryChanged();
  }
  function saveRows() {
    var p = planned();
    if (!p.changes) return;
    saving = true;
    var done = save(p, {
      storage: WTC.state.storage, find: WTC.find, add: WTC.act.add, recount: WTC.recount, set: WTC.act.set,
      touch: WTC.touch, nextPosition: SH.nextPosition, newId: U.newUuid, nowIso: WTC.nowIso
    });
    saving = false;
    // Rows that were saved, or only made a place or shelf, go; a row with a problem stays to be put right.
    var bad = {};
    p.lines.forEach(function (l) { if (l.action === 'bad') bad[l.row] = true; });
    entry.rows = entry.rows.filter(function (r, i) { return bad[i]; });
    entry.types = {};
    keepEntry();
    WTC.persist();
    drawGrid();
    WTC.emit('pantry');
    var said = [];
    if (done.added) said.push(done.added + ' new');
    if (done.changed) said.push(done.changed + ' changed');
    if (done.places) said.push(done.places + (done.places === 1 ? ' new place' : ' new places'));
    if (done.shelves) said.push(done.shelves + (done.shelves === 1 ? ' new shelf' : ' new shelves'));
    $('lsSaved').textContent = 'Saved: ' + said.join(', ') + '.';
  }

  // ---- the page ----
  function build() {
    $('listRoot').innerHTML =
      '<div id="lsTable">' +
        '<button type="button" class="primary sh-wide-button sh-enter" data-act="enter">＋ Type or paste rows</button>' +
        '<label class="sh-search"><span aria-hidden="true">🔎</span><input id="lsSearch" type="search" placeholder="Find a thing or a place" aria-label="Find in the list" autocomplete="off"></label>' +
        '<div id="lsFilters" class="sh-filters" role="group" aria-label="Show"></div>' +
        '<div id="lsRows" class="sh-table-wrap"></div>' +
      '</div>' +
      '<div id="lsEntry" hidden>' +
        '<div class="sh-unit-head"><button type="button" class="sh-back" data-act="table" aria-label="Back to the table">‹</button><h2 class="sh-title">Type or paste rows</h2></div>' +
        '<p class="hint">A name alone is enough. Leave the name empty to make an empty place or shelf. Nothing is saved until you tap Save.</p>' +
        '<div class="sh-ehead" aria-hidden="true"><span>Name</span><span>How many</span><span>Unit</span><span>Place</span><span>Shelf</span></div>' +
        '<div id="lsGrid"></div>' +
        '<button type="button" data-act="addRow">＋ Add a row</button>' +
        '<p class="sh-cap">Or paste rows from a spreadsheet</p>' +
        '<textarea id="lsPaste" rows="3" aria-label="Rows to paste" placeholder="Name, how many, unit, place, shelf" autocapitalize="off"></textarea>' +
        '<button type="button" data-act="paste">Put into the table</button>' +
        '<p id="lsPasted" class="hint" role="status"></p>' +
        '<h3>What will be saved</h3>' +
        '<ul id="lsPlan" class="sh-planlist"></ul>' +
        '<button type="button" id="lsSave" class="big primary sh-wide-button" data-act="save">Save</button>' +
        '<p id="lsSaved" class="sh-note" role="status"></p>' +
      '</div>';
  }
  function setMode(mode) {
    view.mode = mode;
    $('lsTable').hidden = mode !== 'table';
    $('lsEntry').hidden = mode !== 'entry';
    if (mode === 'entry') { drawGrid(); drawPlan(); } else drawTable();
  }
  function render() {
    if (saving) return;
    cache = null;
    if (!WTC.isShown('list')) return;
    if (view.mode === 'table') { drawTable(); return; }
    refreshOptions();     // what is typed stays; only the choices and the outcome are worked out again
    drawPlan();
  }

  build();
  $('listRoot').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) {
      var tr = e.target.closest('tr[data-id]');
      if (tr) SH.openThing(tr.getAttribute('data-id'));
      return;
    }
    var act = b.getAttribute('data-act');
    if (act === 'sort') {
      var key = b.getAttribute('data-key');
      view.dir = view.sort === key ? -view.dir : 1;
      view.sort = key;
      drawTable();
    } else if (act === 'filter') { view.filter = b.getAttribute('data-filter'); drawTable(); }
    else if (act === 'enter') { $('lsSaved').textContent = ''; $('lsPasted').textContent = ''; setMode('entry'); root.scrollTo(0, 0); }
    else if (act === 'table') { setMode('table'); root.scrollTo(0, 0); }
    else if (act === 'addRow') addRow(true);
    else if (act === 'dropRow') {
      entry.rows.splice(+b.parentNode.getAttribute('data-i'), 1);
      drawGrid();
      entryChanged();
    } else if (act === 'paste') paste();
    else if (act === 'save') saveRows();
  });
  function typed(e) {
    var box = e.target;
    if (box.id === 'lsSearch') { view.query = box.value.trim(); drawTable(); return; }
    if (box.hasAttribute('data-kind')) {
      var picked = entry.rows[+box.getAttribute('data-kind')];
      if (picked && picked.kind !== box.value) { picked.kind = box.value; entryChanged(); }
      return;
    }
    if (box.hasAttribute('data-type')) {
      var key = box.getAttribute('data-type');
      if (entry.types[key] !== box.value) { entry.types[key] = box.value; entryChanged(); }
      return;
    }
    var f = box.getAttribute('data-f');
    if (!f) return;
    var i = +box.parentNode.getAttribute('data-i'), row = entry.rows[i];
    if (!row || (box.tagName !== 'SELECT' && row[f] === box.value)) return;
    if (box.tagName === 'SELECT') {
      if (box.value === NEW) {
        if (f === 'place') { row.newPlace = true; row.place = ''; row.shelf = ''; row.newShelf = false; }
        else { row.newShelf = true; row.shelf = ''; }
        row.touched = true;
        drawRow(i);
        rowElements()[i].querySelector('[data-f="' + f + '"]').focus();
        entryChanged();
        return;
      }
      if (row[f] === box.value) return;
    }
    row[f] = box.value;
    row.touched = true;
    if (f === 'name') row.kind = '';    // another name, another guess
    // Another place: a shelf it does not have is not carried across.
    if (f === 'place' && box.tagName === 'SELECT') {
      var p = placeByName(row.place);
      if (!row.place || (row.shelf && (!p || shelfIndex(shelvesOf(p), row.shelf) === -1))) { row.shelf = ''; row.newShelf = false; }
      drawRow(i);
      rowElements()[i].querySelector('[data-f="place"]').focus();
    } else if (f === 'place') {
      var shelf = rowElements()[i].querySelector('select[data-f="shelf"]');
      if (shelf) { shelf.innerHTML = shelfOptions(row); shelf.disabled = !row.place && !row.shelf; }
    }
    // A name typed in the last row: there is always an empty one below.
    if (f === 'name' && row.name && i === entry.rows.length - 1) addRow(false);
    if ((f === 'place' || f === 'shelf') && box.tagName === 'SELECT') follow(i);
    entryChanged();
  }
  // Older Safari fires only one of these for a select, so both are heard.
  $('listRoot').addEventListener('input', typed);
  $('listRoot').addEventListener('change', function (e) {
    typed(e);
    var box = e.target, f = box.getAttribute && box.getAttribute('data-f');
    if (box.tagName === 'INPUT' && (f === 'place' || f === 'shelf')) {
      var i = +box.parentNode.getAttribute('data-i'), row = entry.rows[i];
      // Left empty: back to the list of places or shelves.
      if (row && !box.value.trim()) {
        if (f === 'place') row.newPlace = false; else row.newShelf = false;
        setTimeout(function () { drawPicks(i); }, 0);
      }
      follow(i);
      setTimeout(refreshOptions, 0);
    }
  });
  $('listRoot').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var tr = e.target.tagName === 'TR' && e.target.getAttribute('data-id');
    if (tr) { e.preventDefault(); SH.openThing(tr); return; }
    if (e.target.tagName !== 'INPUT' || !e.target.parentNode.hasAttribute('data-i')) return;
    e.preventDefault();
    var i = +e.target.parentNode.getAttribute('data-i');
    if (i === entry.rows.length - 1) addRow(true);
    else rowElements()[i + 1].querySelector('[data-f="name"]').focus();
  });

  WTC.on('tab:list', function () { cache = null; setMode(view.mode); });
  WTC.on('pantry', render);
})(typeof window !== 'undefined' ? window : globalThis);
