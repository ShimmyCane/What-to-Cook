/* What to Make — Shelves: every place in miniature, one place shelf by shelf, a thing's panel, "+" on a shelf,
 * adding and changing places, and "Still here?". Pictures come from js/sprites.js and js/shape.js, styles from
 * shelves.css. A change to a line goes through js/pantry.js (WTC.act), which writes the ledger.
 *
 * HOOKS for js/arrange.js and js/list.js (both load after this file)
 *
 *   WTC.shelves.current()         { view: 'home' | 'place' | 'check', placeId, place, query }
 *                                 placeId: a wtc_storage id or 'unsorted'. place: that row, null for Unsorted.
 *   WTC.shelves.openPlace(id)     go to a place ('unsorted' works);  openHome()
 *   WTC.shelves.openThing(id)     the thing panel, from any tab (it lies over the page)
 *   WTC.shelves.render()          draw the screen again (also happens on WTC.emit('pantry'))
 *   WTC.on('shelves', fn)         fn() after every draw of this screen. A draw replaces the HTML, so add your
 *                                 buttons and classes then. Listeners put on #shPlace itself stay.
 *   WTC.shelves.hooks.move = function (itemId) {}
 *                                 the panel's Move button calls it, after closing. No button until it is set.
 *   WTC.shelves.hooks.tap = function (itemId, cell, event) { return true; }
 *                                 a tap on a thing on a shelf; return true and the panel stays shut.
 *
 *   One place, inside #shPlace:
 *     div.sh-unit-head > a.sh-back, h2.sh-title, span.sh-head-tools (empty, for an Arrange button), button[data-act=editPlace]
 *     div.sh-furniture > section.sh-shelf > div.sh-shelf-head > h3.sh-shelf-name, button.sh-add[data-shelf]
 *                                         + div.sh-row[data-storage][data-shelf] > button.sh-cell[data-id]
 *     data-storage is the place id, '' for Unsorted. data-shelf counts from the top, 0 first.
 *     Do not use data-act="add" or "editPlace" for your own buttons.
 *
 *   WTC.shelves.linesOn(placeId, shelf)   the lines on a shelf, in the order drawn (by position first)
 *   WTC.shelves.placeIdOf(item)           the place a line shows in, or 'unsorted'
 *   WTC.shelves.shelfOf(item, place)      the shelf it shows on (a line nobody has placed skips a fridge door)
 *   WTC.shelves.nextPosition(placeId, shelf)
 *   WTC.shelves.describe(item)            { item, place, placeId, placeName, shelf, shelfName, amount (words),
 *                                           draw (WTCStock.drawState), shape, color, look (Sprites.look) }
 *
 *   Moving:  var r = WTCStock.moveLine(item, { place: rowOrNull, shelf: 0, position: 1 }, WTC.state.items, WTC.places());
 *            if (r.ok) WTC.act.apply(r.changes);
 *   Undo:    WTC.act.apply(r.changes.map(function (c) { return { id: c.id, set: c.was }; }));
 *
 *   The List tab: draw into #listRoot on WTC.on('tab:list') and, when WTC.isShown('list'), on WTC.on('pantry').
 *   A new line elsewhere (Add, Put away) lands on a shelf by its storage_id, shelf and position. */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, M = root.WTCMerge, P = root.Sprites, P2 = root.WTCParse, G = root.WTCShape, U = root.WTCUtil, $ = WTC.$;
  var items = WTC.state.items, checks = WTC.state.checks, esc = P.esc;
  var UNSORTED = 'unsorted';
  var UNSORTED_PLACE = { id: null, name: 'Unsorted', type: 'box', shelves: ['Not in a place yet'] };
  var MINIS = 12;    // things drawn on one shelf of a miniature; the rest are counted
  var TYPES = [['fridge', '🧊', 'Fridge'], ['freezer', '❄️', 'Freezer'], ['pantry', '🥫', 'Pantry'], ['cabinet', '🚪', 'Cabinet'],
    ['closet', '🧺', 'Closet'], ['rack', '🧰', 'Shelf rack'], ['drawer', '🗄️', 'Drawers'], ['box', '📦', 'Box'],
    ['attic', '🏚️', 'Attic'], ['shed', '🌱', 'Shed']];
  var NAME_ICONS = [[/sink|clean|laundry/i, '🧽'], [/medicine|first aid/i, '💊'], [/tool|workshop/i, '🔧'], [/craft|sewing/i, '✂️']];
  var NEW_SHELVES = {
    fridge: ['Door', 'Top shelf', 'Middle shelf', 'Bottom shelf', 'Crisper drawer'], freezer: ['Top drawer', 'Middle drawer', 'Bottom drawer'],
    pantry: ['Top shelf', 'Middle shelf', 'Bottom shelf'], cabinet: ['Top shelf', 'Bottom shelf'], closet: ['Top shelf', 'Middle shelf', 'Bottom shelf'],
    rack: ['Top shelf', 'Bottom shelf'], drawer: ['Top drawer', 'Middle drawer', 'Bottom drawer'], box: ['Inside'], attic: ['Shelf', 'Floor'], shed: ['Shelf', 'Floor']
  };

  var screen = { view: 'home', placeId: null };
  var query = '';
  var sheet = null;     // the panel lying over the page: { kind: 'thing' | 'add' | 'place' | 'list', ... }
  var hooks = { move: null, tap: null };

  // ---- places and shelves ----
  function shelvesOf(p) { return Array.isArray(p.shelves) && p.shelves.length ? p.shelves.map(String) : ['Shelf']; }
  function isDoor(p, name) { return p.type === 'fridge' && /^\s*door\b/i.test(name || ''); }
  function defaultShelf(p) {
    var names = shelvesOf(p), i;
    for (i = 0; i < names.length; i++) if (!isDoor(p, names[i])) return i;
    return 0;
  }
  function shelfOf(it, p) {
    var n = Math.max(0, Math.min(shelvesOf(p).length - 1, Math.floor(+it.shelf || 0)));
    // Nobody has put it anywhere: not on a fridge door, but on the first shelf inside.
    return n === 0 && p.id && it.storage_id !== p.id ? defaultShelf(p) : n;
  }
  function findPlace(id) { return WTC.places().filter(function (p) { return p.id === id; })[0] || null; }
  function rowFor(id) { return id === UNSORTED ? UNSORTED_PLACE : findPlace(id); }
  function placeIdOf(it, places) { var p = S.storageOf(it, places || WTC.places()); return p ? p.id : UNSORTED; }
  function locationFor(p) { return p && /^(fridge|freezer|pantry)$/.test(p.type) ? p.type : 'other'; }
  function typeIcon(type) { return (TYPES.filter(function (t) { return t[0] === type; })[0] || TYPES[3])[1]; }
  function iconOf(p) {
    if (!p.id) return '📦';
    var named = NAME_ICONS.filter(function (n) { return n[0].test(p.name); })[0];
    return named ? named[1] : typeIcon(p.type);
  }

  // ---- words ----
  function days(n) { return n + (n === 1 ? ' day' : ' days'); }
  function quarters(n) {
    var q = Math.round(n * 4) / 4;
    if (Math.abs(n - q) > 0.01) return String(S.round2(n));
    var w = Math.floor(q), f = q - w, mark = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '';
    return (w || !mark ? String(w) : '') + mark;
  }
  // "bottle (24 oz, half left)" is a bottle.
  function shortUnit(u) { return String(u || '').split('(')[0].trim(); }
  function amountText(it, d, shape) {
    if (d.out) return 'out';
    if (!d.counted) return '';
    if (it.kind === 'tool') return d.count === 1 ? 'here' : '× ' + quarters(d.count);
    if (S.isMeasure(it.unit) && !(it.full_quantity > 0)) return S.round2(d.count) + ' ' + shortUnit(it.unit);
    if (d.single) return d.level != null && (it.full_quantity > 0 || d.level < 1) ? Math.round(d.level * 100) + '%' : '× ' + quarters(d.count);
    if (d.keep > 1 || (shape === 'eggs' && d.keep)) return quarters(d.count) + ' of ' + quarters(d.keep);
    return '× ' + quarters(d.count);
  }
  function whyText(ask) {
    if (ask.why === 'past') return 'Its date passed ' + days(ask.days) + ' ago.';
    if (ask.why === 'gone') return 'At the usual rate there is none left (counted ' + days(ask.days) + ' ago).';
    return 'Nobody has checked it for ' + days(ask.days) + '.';
  }

  // ---- what is on the shelves ----
  function describe(it, usage, places) {
    places = places || WTC.places();
    var p = S.storageOf(it, places), shelf = p ? shelfOf(it, p) : 0;
    var d = S.drawState(it, usage || S.usageIndex(items, checks)), g = G.guess(it);
    return { item: it, place: p, placeId: p ? p.id : UNSORTED, placeName: p ? p.name : 'Unsorted', shelf: shelf,
      shelfName: shelvesOf(p || UNSORTED_PLACE)[shelf], draw: d, shape: g.shape, color: g.color,
      look: P.look(d, g.shape, it.unit), amount: amountText(it, d, g.shape) };
  }
  // Things that ran out and keep their dashed outline: one per name with nothing in stock, if there is a number
  // to keep, or (no number set) it was finished lately, as Restock counts it. A number of 0 means: do not.
  function outlines() {
    var here = {}, last = {}, ended = S.endTimes(checks);
    S.inStock(items).forEach(function (it) { here[S.norm(it.name)] = true; });
    items.forEach(function (it) {
      var k = S.norm(it.name);
      if (it.status === 'in_stock' || !S.isConsumable(it) || here[k]) return;
      if (!last[k] || M.time(S.endedAt(it, ended)) > M.time(S.endedAt(last[k], ended))) last[k] = it;
    });
    return Object.keys(last).map(function (k) { return last[k]; }).filter(function (it) {
      if (it.keep_quantity != null) return it.keep_quantity > 0;
      var at = S.parseDay(S.endedAt(it, ended));
      return it.status !== 'tossed' && !!at && S.daysBetween(at, S.today()) <= S.RULES.windowDays;
    });
  }
  function collect() {
    var places = WTC.places(), usage = S.usageIndex(items, checks);
    return S.inStock(items).concat(outlines()).map(function (it) { return describe(it, usage, places); });
  }
  function byOrder(a, b) {
    return (+a.item.position || 0) - (+b.item.position || 0) ||
      String(a.item.category || '~').localeCompare(String(b.item.category || '~')) || String(a.item.name).localeCompare(String(b.item.name));
  }
  function matches(it, q) { return [it.name, it.category, it.notes].join(' ').toLowerCase().indexOf(q) !== -1; }
  function counts(list) {
    var c = { soon: 0, low: 0, out: 0, ask: 0 };
    list.forEach(function (v) { if (v.draw.soon) c.soon++; if (v.draw.low) c.low++; if (v.draw.out) c.out++; if (v.draw.ask) c.ask++; });
    return c;
  }
  var COUNTS = [['soon', 'use soon'], ['low', 'low'], ['out', 'out'], ['ask', 'to check']];
  function chips(list) {
    var c = counts(list);
    var html = COUNTS.map(function (k) { return c[k[0]] ? P.tag(k[0], c[k[0]] + ' ' + k[1]) : ''; }).join('');
    return html || (list.length ? P.tag('ok', 'all good') : P.tag('none', 'empty'));
  }
  function linesOn(placeId, shelf) {
    return collect().filter(function (v) { return v.placeId === placeId && v.shelf === shelf; }).sort(byOrder)
      .map(function (v) { return v.item; });
  }
  function nextPosition(placeId, shelf) {
    return linesOn(placeId, shelf).reduce(function (max, it) { return Math.max(max, +it.position || 0); }, 0) + 1;
  }

  // ---- the screen: home ----
  function placeCard(p, inside, q) {
    var hits = q ? inside.filter(function (v) { return matches(v.item, q); }) : [];
    var shelves = shelvesOf(p).map(function (name, i) {
      var on = inside.filter(function (v) { return v.shelf === i; }).sort(byOrder), shown = on;
      if (on.length > MINIS) {    // what a search found is always among those drawn
        var keep = on.filter(function (v) { return hits.indexOf(v) !== -1; })
          .concat(on.filter(function (v) { return hits.indexOf(v) === -1; })).slice(0, MINIS);
        shown = on.filter(function (v) { return keep.indexOf(v) !== -1; });
      }
      return shown.map(function (v) {
        return P.mini({ shape: v.shape, color: v.color, pieces: v.look.pieces, state: v.look.state + (hits.indexOf(v) !== -1 ? ' hit' : '') });
      }).join('') + (on.length > shown.length ? '<span class="sh-mmore">+' + (on.length - shown.length) + '</span>' : '');
    });
    var found = hits.slice(0, 4).map(function (v) {
      return esc(v.item.name) + (v.amount ? ' · ' + esc(v.amount) : '') + ' · ' + esc(v.shelfName);
    }).join('<br>') + (hits.length > 4 ? '<br>and ' + (hits.length - 4) + ' more' : '');
    return P.place({ href: '#place/' + encodeURIComponent(p.id || UNSORTED), type: p.type, name: p.name, icon: iconOf(p),
      shelves: shelves, chips: chips(inside), found: found, state: q && !hits.length ? 'faded' : '' });
  }
  function drawHome() {
    var all = collect(), q = query.toLowerCase(), c = counts(all);
    var found = q ? all.filter(function (v) { return matches(v.item, q); }) : [];
    $('shSummary').innerHTML = q ? '<span>' + (found.length ? found.length + ' found' : 'Not in stock.') + '</span>'
      : COUNTS.map(function (k) {
        return c[k[0]] ? '<button type="button" class="sh-sum" data-act="' + (k[0] === 'ask' ? 'check' : 'sum') + '" data-kind="' + k[0] + '">' +
          P.tag(k[0], c[k[0]] + ' ' + k[1]) + '</button>' : '';
      }).join('') || (all.length ? P.tag('ok', 'all good') : '<span class="sh-none">Nothing recorded yet. Open a place and tap ＋ on a shelf.</span>');
    var places = WTC.places();
    if (all.some(function (v) { return v.placeId === UNSORTED; })) places.push(UNSORTED_PLACE);
    $('shHouse').innerHTML = places.map(function (p) {
      var id = p.id || UNSORTED;
      return placeCard(p, all.filter(function (v) { return v.placeId === id; }), q);
    }).join('') + '<button type="button" class="sh-place sh-new" data-act="addPlace"><span class="sh-plus">＋</span>' +
      '<span class="sh-pname">Add a place</span><span class="sh-chiprow">cabinet, drawer, box…</span></button>';
    drawGone(q, all);
  }
  // Something searched for that is not here at all: what happened to it, and when.
  function drawGone(q, all) {
    var box = $('shGone');
    box.textContent = '';
    if (!q) return;
    var here = {}, last = {}, ended = S.endTimes(checks);
    all.forEach(function (v) { here[S.norm(v.item.name)] = true; });
    items.filter(function (it) { return it.status !== 'in_stock' && S.isConsumable(it) && !here[S.norm(it.name)] && matches(it, q); })
      .forEach(function (it) {
        var k = S.norm(it.name);
        if (!last[k] || M.time(S.endedAt(it, ended)) > M.time(S.endedAt(last[k], ended))) last[k] = it;
      });
    Object.keys(last).sort().forEach(function (k) {
      var it = last[k], li = U.el('li', 'slot'), txt = U.el('div', 'grow'), day = S.parseDay(S.endedAt(it, ended));
      txt.appendChild(U.el('div', 'sname', it.name));
      txt.appendChild(U.el('div', 'meta', (it.status === 'tossed' ? 'tossed' : 'finished') + (day ? ' on ' + S.isoDay(day) : '')));
      var add = U.button('tiny', '🛒', function () { WTC.addToShopping([{ name: it.name, unit: shortUnit(it.unit) }]); add.textContent = '🛒 On the list'; });
      add.setAttribute('aria-label', 'Add ' + it.name + ' to the shopping list');
      li.appendChild(txt); li.appendChild(add); box.appendChild(li);
    });
  }

  // ---- the screen: one place ----
  function cellOf(v) {
    var q = query.toLowerCase();
    return P.cell({ id: v.item.id, name: v.item.name, amount: v.amount, shape: v.shape, color: v.color, pieces: v.look.pieces,
      total: v.draw.count == null ? null : quarters(v.draw.count), tags: v.look.tags,
      state: v.look.state + (q ? (matches(v.item, q) ? ' hit' : ' dim') : '') });
  }
  function head(title, tools) {
    return '<div class="sh-unit-head"><a class="sh-back" href="#shelves" aria-label="All places">‹</a><h2 class="sh-title">' + title + '</h2>' + (tools || '') + '</div>';
  }
  function drawPlace() {
    var p = rowFor(screen.placeId);
    if (!p) { screen = { view: 'home', placeId: null }; draw(); return; }
    var inside = collect().filter(function (v) { return v.placeId === screen.placeId; });
    var shelves = shelvesOf(p).map(function (name, i) {
      return { name: name, head: '<button type="button" class="sh-add" data-act="add" data-shelf="' + i + '" aria-label="Add to ' + esc(name) + '">＋</button>',
        html: inside.filter(function (v) { return v.shelf === i; }).sort(byOrder).map(cellOf).join('') };
    });
    $('shPlace').innerHTML = head(iconOf(p) + ' ' + esc(p.name), '<span class="sh-head-tools"></span>' +
      (p.id ? '<button type="button" class="sh-icon" data-act="editPlace" aria-label="Name, shelves, remove">✎</button>' : '')) +
      (query ? '<p class="sh-finding"><span>Finding “' + esc(query) + '”</span><button type="button" class="sh-icon" data-act="clearFind" aria-label="Stop finding">✕</button></p>' : '') +
      P.furniture(p.type, shelves, { id: p.id }) +
      '<p class="sh-hint">Tap a thing to see it. Dashed outline: how many are missing from what you like to keep.</p>';
  }

  // ---- the screen: "Still here?" ----
  function asks() {
    var usage = S.usageIndex(items, checks), order = { past: 0, gone: 1, stale: 2 };
    return S.inStock(items).map(function (it) { return { item: it, ask: S.askAbout(it, usage), usage: usage }; })
      .filter(function (x) { return x.ask; })
      .sort(function (a, b) { return order[a.ask.why] - order[b.ask.why] || b.ask.days - a.ask.days || a.item.name.localeCompare(b.item.name); });
  }
  function drawCheck() {
    var list = asks(), places = WTC.places();
    $('shCheck').innerHTML = head('Still here?') + '<p class="sh-hint">Nothing is removed without your answer.</p><ul class="sh-asks">' +
      list.map(function (x) {
        var v = describe(x.item, x.usage, places);
        return '<li class="sh-question" data-id="' + esc(x.item.id) + '"><div class="sh-question-pic">' +
          P.thumb(v.shape, { color: v.color, level: v.draw.single ? v.draw.level : 1 }, 52) + '</div><div class="sh-question-text"><b>' + esc(x.item.name) + '</b>' +
          '<div class="meta">' + esc(whyText(x.ask)) + '</div><div class="meta">' + esc(v.placeName + (v.place ? ' · ' + v.shelfName : '') + (v.amount ? ' · ' + v.amount : '')) +
          '</div></div><div class="sh-actions"><button type="button" class="primary" data-act="yes">✓ Yes</button>' +
          (S.isConsumable(x.item) ? '<button type="button" data-act="finish">Used up</button>' : '') +
          '<button type="button" class="warm" data-act="toss">Tossed</button></div></li>';
      }).join('') + '</ul>' + (list.length ? '' : '<p class="empty">All checked. ✅</p>');
  }

  function draw() {
    if (!WTC.isShown('shelves')) return;
    $('shHome').hidden = screen.view !== 'home';
    $('shPlace').hidden = screen.view !== 'place';
    $('shCheck').hidden = screen.view !== 'check';
    if (screen.view !== 'place') $('shPlace').innerHTML = '';
    if (screen.view !== 'check') $('shCheck').innerHTML = '';
    if (screen.view === 'place') drawPlace(); else if (screen.view === 'check') drawCheck(); else drawHome();
    WTC.emit('shelves');
  }

  // ---- the panel of one thing ----
  function bigPicture(v) {
    var dim = P.size(v.shape), one = v.look.pieces[0];
    if (v.draw.single && v.shape !== 'eggs' && one) {
      return P.sprite(v.shape, { color: v.color, level: one.level, ghost: one.ghost, scale: Math.min(150 / Math.max(72, dim[1]), 130 / dim[0]) });
    }
    var plain = P.stack(v.shape, v.look.pieces, { color: v.color });
    return P.stack(v.shape, v.look.pieces, { color: v.color, scale: Math.min(1.5, 130 / Math.max(1, plain.width)) }).html;
  }
  function factsOf(v, usage) {
    var it = v.item, out = [], here = it.status === 'in_stock', left = S.daysLeft(it), f = here ? S.forecast(it, usage) : null;
    if (it.size_label) out.push('Size: ' + it.size_label);
    if (it.unit && !S.isMeasure(it.unit)) out.push('Unit: ' + it.unit);
    if (!here) {
      var ended = S.parseDay(S.endedAt(it, S.endTimes(checks)));
      out.push((it.status === 'tossed' ? 'Tossed' : 'Finished') + (ended ? ' on ' + S.isoDay(ended) : ''));
    } else {
      if (left != null) out.push(left < 0 ? 'Past its date by ' + days(-left) : left === 0 ? 'Use today' : left <= 60 ? 'Use by: in ' + days(left) : 'Use by ' + it.expires_on);
      if (f && f.source === 'set') out.push('About ' + f.left + ' left (' + f.pct + '%, a guess)');
      if (f) out.push('Uses about ' + (f.perDay >= 1 ? S.round1(f.perDay) + ' a day' : S.round1(f.perDay * 7) + ' a week') + ', lasts ' + days(f.lasts));
      if (f && f.spare > 0) out.push('About ' + f.spare + ' may be left over by then');
      var seen = [it.counted_on, it.reviewed_on].filter(Boolean).sort().pop(), age = seen ? Math.max(0, S.daysBetween(S.parseDay(seen), S.today())) : null;
      out.push(it.quantity == null ? 'Not counted yet' : age == null ? 'Never checked' : age === 0 ? 'Checked today' : 'Checked ' + days(age) + ' ago');
    }
    if (it.tracking === 'low') out.push('Lower priority');
    if (it.notes) out.push(it.notes.length > 160 ? it.notes.slice(0, 157) + '…' : it.notes);
    return out;
  }
  function button(act, text, cls, extra) {
    return '<button type="button" class="' + (cls || '') + '" data-act="' + act + '"' + (extra || '') + '>' + text + '</button>';
  }
  function numberInput(key, value, label) {
    return '<input type="number" class="sh-num" data-key="' + key + '" step="any" min="0" inputmode="decimal" value="' + esc(value == null ? '' : value) +
      '" placeholder="?" aria-label="' + esc(label) + '">';
  }
  function stepper(label, key, value) {
    return '<div><p class="sh-cap">' + label + '</p><div class="sh-stepper">' + button('step', '−', '', ' data-key="' + key + '" data-by="-1" aria-label="' + label + ' less"') +
      numberInput(key, value, label) + button('step', '＋', '', ' data-key="' + key + '" data-by="1" aria-label="' + label + ' more"') + '</div></div>';
  }
  function field(label, key, value) { return '<div><p class="sh-cap">' + esc(label) + '</p>' + numberInput(key, value, label) + '</div>'; }
  var LEVELS = [[0, 'Empty'], [0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1, 'Full']];
  function fillButtons(level) {
    return '<p class="sh-cap">How full?</p><div class="sh-seg">' + LEVELS.map(function (o) {
      var on = level != null && Math.round(level * 4) / 4 === o[0];
      return button('fill', o[1], on ? 'sh-on' : '', ' data-level="' + o[0] + '" aria-pressed="' + on + '"');
    }).join('') + '</div>';
  }
  // How full, or how many, and how many to keep.
  function controls(v) {
    var it = v.item, d = v.draw, unit = shortUnit(it.unit), here = it.status === 'in_stock';
    var now = it.quantity == null ? null : here ? S.round2(S.holding(it)) : 0;
    var keep = it.keep_quantity > 0 ? it.keep_quantity : 0;
    var measured = S.isMeasure(it.unit);
    if (!S.isConsumable(it)) return '<div class="sh-pair">' + stepper('How many?', 'quantity', now) + '</div>';
    var keeper = measured ? field('Keep on hand (' + unit + ')', 'keep', keep) : stepper('Keep on hand', 'keep', keep);
    var amount = measured || it.full_quantity > 0 ? field('How much?' + (unit ? ' (' + unit + ')' : ''), 'quantity', now)
      : stepper(it.quantity == null ? 'Or how many?' : 'How many?', 'quantity', now);
    if (d.single && measured && !(it.full_quantity > 0)) {
      return '<div class="sh-pair">' + amount + field('A full one holds (' + unit + ')', 'full', null) + keeper + '</div>';
    }
    // A single jar or bag: how full. The number stays too, so that one can become two again.
    return (d.single && v.shape !== 'eggs' ? fillButtons(d.level) : '') + '<div class="sh-pair">' + amount + keeper + '</div>';
  }
  function option(value, text, chosen) { return '<option value="' + value + '"' + (value === chosen ? ' selected' : '') + '>' + text + '</option>'; }
  function textField(label, key, value, attrs) {
    return '<label>' + label + '<input ' + (attrs || 'type="text"') + ' data-f="' + key + '" value="' + esc(value == null ? '' : value) + '" autocomplete="off"></label>';
  }
  function detailsForm(it) {
    var kind = it.kind === 'supply' || it.kind === 'tool' || it.kind === 'space' ? it.kind : 'food';
    var tracking = it.tracking || 'priority';
    return '<div class="sh-form">' + textField('Name', 'name', it.name) +
      '<div class="sh-two"><label>Kind<select data-f="kind">' + option('food', 'Food', kind) + option('supply', 'Supply', kind) + option('tool', 'Tool, kept', kind) +
      (kind === 'space' ? option('space', 'Space', kind) : '') + '</select></label>' + textField('Unit', 'unit', it.unit, 'type="text" list="units"') + '</div>' +
      '<div class="sh-two">' + textField('Size', 'size_label', it.size_label) + textField('Use by', 'expires_on', it.expires_on, 'type="date"') + '</div>' +
      '<div class="sh-two">' + textField('Eats per day', 'daily_rate', it.daily_rate, 'type="number" step="any" min="0" inputmode="decimal" placeholder="learned"') +
      textField('A full one holds', 'full_quantity', it.full_quantity, 'type="number" step="any" min="0" inputmode="decimal"') + '</div>' +
      (it.daily_rate && it.quantity != null && it.status === 'in_stock' ? '<div class="sh-actions">' + button('ate_more', 'Ate more') + button('ate_about_right', 'About right') + button('ate_less', 'Ate less') + '</div>' : '') +
      '<label>Tracking<select data-f="tracking">' + option('priority', 'Priority', tracking) + option('low', 'Lower priority', tracking) + '</select></label>' +
      '<label class="check"><input type="checkbox" data-f="fav"' + (it.fav ? ' checked' : '') + '> ⭐ Favourite</label>' +
      '<label>Notes<textarea data-f="notes" rows="2">' + esc(it.notes || '') + '</textarea></label>' +
      '<p class="sh-error" role="alert">' + esc(sheet.error || '') + '</p>' + button('save', 'Save details', 'primary sh-wide-button') + '</div>';
  }
  function onList(name) { return WTC.state.shopping.some(function (r) { return !r.removed && S.norm(r.name) === S.norm(name); }); }
  function thingHtml() {
    var it = WTC.find(sheet.id);
    if (!it) return null;
    var usage = S.usageIndex(items, checks), v = describe(it, usage), here = it.status === 'in_stock';
    var live = here || sheet.wasHere, consumable = S.isConsumable(it), ask = S.askAbout(it, usage);
    var life = here && consumable ? S.lifeLeft(it) : null;
    var html = '<div class="sh-item-top"><div class="sh-big">' + bigPicture(v) + '</div><div><h2>' + esc(it.name) + '</h2>' +
      '<p class="sh-crumb">' + esc(v.place ? v.placeName + ' › ' + v.shelfName : 'Unsorted') + '</p>' +
      '<p>' + v.look.tags + ' <span class="sh-amount">' + esc(v.amount || 'not counted') + '</span></p>' +
      '<p class="sh-facts">' + factsOf(v, usage).map(esc).join('<br>') + '</p></div></div>';
    if (life != null) html += '<div class="life ' + S.shelfState(it) + '" title="' + life + '% of its shelf life left"><i style="width:' + life + '%"></i></div>';
    if (ask) {
      html += '<div class="sh-askbox"><p><b>Still here?</b> ' + esc(whyText(ask)) + '</p><div class="sh-actions">' +
        button('yes', '✓ Yes, still here', 'primary') + button('allAsks', 'All to check') + '</div></div>';
    }
    if (live) html += controls(v);
    else {
      html += '<p class="sh-cap">Got more?</p><div class="sh-inline"><input type="number" class="sh-again" step="any" min="0" inputmode="decimal" value="' +
        esc(it.keep_quantity > 0 ? it.keep_quantity : 1) + '" aria-label="How many">' + button('again', 'Put it on the shelf', 'primary') + '</div>';
    }
    if (here && it.expires_on && consumable) {
      var curve = it.decay_curve === 'quadratic' ? 'quadratic' : 'linear';
      html += '<p class="sh-cap">How it goes off</p><div class="sh-seg sh-words">' +
        button('curve', 'Steadily', curve === 'linear' ? 'sh-on' : '', ' data-curve="linear"') +
        button('curve', 'Fine for a while, then fast', curve === 'quadratic' ? 'sh-on' : '', ' data-curve="quadratic"') + '</div>';
    }
    if (here && consumable && it.quantity != null && S.holding(it) > 0) {
      html += '<div class="sh-inline"><label>Amount' + (it.unit ? ' (' + esc(shortUnit(it.unit)) + ')' : '') +
        '<input type="number" class="sh-some" step="any" min="0" inputmode="decimal" value="' + WTC.act.step(it) + '"></label>' +
        button('useSome', 'Used some', 'primary') + '</div>';
    }
    html += '<div class="sh-actions">' +
      (here && consumable ? button('finish', 'Used up') : '') +
      (here ? button('toss', 'Tossed', 'warm') : '') +
      (consumable ? button('shop', onList(it.name) ? '🛒 On the list' : '🛒 Add to list') : '') +
      (hooks.move ? button('move', '✥ Move') : '') +
      (!live && consumable && it.keep_quantity !== 0 ? button('forget', 'Not needed any more') : '') +
      button('details', '✎ Details', '', ' aria-expanded="' + !!sheet.details + '"') + '</div>';
    return html + (sheet.details ? detailsForm(it) : '');
  }
  // The same thing again: a new line with what is known about it, on the same shelf.
  function again(it, quantity) {
    var copy = { quantity: quantity, quality: 'new', notes: '' };
    ['name', 'kind', 'category', 'subcategory', 'unit', 'shape', 'size_label', 'full_quantity', 'keep_quantity', 'decay_curve',
      'stored_location', 'storage_id', 'shelf', 'position', 'fav', 'tracking', 'daily_rate'].forEach(function (k) {
      if (it[k] !== undefined) copy[k] = it[k];
    });
    return WTC.act.add(copy);
  }
  function saveDetails(it) {
    var box = $('shOverlay');
    function val(key) { var e = box.querySelector('[data-f="' + key + '"]'); return e ? e.value.trim() : ''; }
    function num(key) { var n = parseFloat(val(key)); return isNaN(n) || n <= 0 ? null : n; }
    var name = val('name') || it.name, expires = val('expires_on') || null, mine = placeIdOf(it);
    var twin = it.status === 'in_stock' && items.some(function (o) {
      return o !== it && o.status === 'in_stock' && S.norm(o.name) === S.norm(name) && (o.expires_on || null) === expires &&
        o.stored_location === it.stored_location && placeIdOf(o) === mine;
    });
    if (twin) {   // said in place, so what was typed stays
      box.querySelector('.sh-error').textContent = 'There is already a “' + name + '” with that date here. Change the name or the date.';
      return false;
    }
    sheet.error = '';
    var kind = val('kind'), unit = val('unit'), rate = num('daily_rate');
    if (unit !== (it.unit || '')) WTC.recount(it, it.quantity, unit);
    if (rate && !it.counted_on) it.counted_on = WTC.todayIso();
    WTC.act.set(it, { name: name, expires_on: expires, kind: kind !== 'food' ? kind : it.kind === 'wet' || it.kind === 'dry' ? it.kind : 'dry',
      daily_rate: rate, size_label: val('size_label'), full_quantity: num('full_quantity'), tracking: val('tracking'),
      fav: box.querySelector('[data-f="fav"]').checked, notes: val('notes') });
    sheet.details = false;
    return true;
  }
  function setNumber(key, value) {
    var it = WTC.find(sheet.id);
    if (!it) return;
    if (key === 'quantity') { if (value != null) WTC.act.setAmount(it, value); }
    else if (key === 'keep') WTC.act.set(it, { keep_quantity: value > 0 ? value : null });
    else if (key === 'full') WTC.act.set(it, { full_quantity: value > 0 ? value : null });
  }
  function thingAction(act, b) {
    var it = WTC.find(sheet.id), box = $('shOverlay');
    if (!it) { closeSheet(); return; }
    if (act === 'fill') WTC.act.setAmount(it, +b.getAttribute('data-level') * (it.full_quantity > 0 ? +it.full_quantity : 1));
    else if (act === 'step') {
      var key = b.getAttribute('data-key'), by = +b.getAttribute('data-by') * (/^(g|ml|grams?)$/i.test(it.unit || '') ? 100 : 1);
      var from = key === 'keep' ? +it.keep_quantity || 0 : it.status === 'in_stock' ? S.holding(it) : 0;
      if (key === 'quantity' && it.quantity == null) {
        if (by < 0) return;      // nothing counted: one less would mean "none left"
        from = 0;
      }
      setNumber(key, Math.max(0, S.round2(from + by)));
    } else if (act === 'useSome') WTC.act.use(it, parseFloat(box.querySelector('.sh-some').value));
    else if (act === 'finish') WTC.act.finish(it);
    else if (act === 'toss') WTC.act.toss(it);
    else if (act === 'yes') WTC.act.keep(it);
    else if (act === 'allAsks') { closeSheet(); openCheck(); return; }
    else if (act === 'curve') WTC.act.set(it, { decay_curve: b.getAttribute('data-curve') });
    else if (act === 'shop') { WTC.addToShopping([{ name: it.name, unit: shortUnit(it.unit) }]); }
    else if (act === 'move') { closeSheet(); if (hooks.move) hooks.move(it.id); return; }
    else if (act === 'forget') { WTC.act.set(it, { keep_quantity: 0 }); closeSheet(); return; }
    else if (act === 'again') {
      var n = parseFloat(box.querySelector('.sh-again').value);
      if (n > 0) { openThing(again(it, S.round2(n)).id); return; }
    } else if (act === 'details') {
      sheet.details = !sheet.details; sheet.error = '';
      drawSheet();
      var form = box.querySelector('.sh-form'), panel = box.firstChild;
      if (form) panel.scrollTop = form.offsetTop - 70;
      return;
    }
    else if (act === 'save') { if (!saveDetails(it)) return; }
    else if (act === 'ate_more' || act === 'ate_about_right' || act === 'ate_less') WTC.act.feedback(it, act);
    drawSheet();
  }

  // ---- the lines behind a count on the home screen ----
  function listHtml() {
    var kind = sheet.filter;
    var list = collect().filter(function (v) { return v.draw[kind]; }).sort(function (a, b) {
      var x = S.daysLeft(a.item), y = S.daysLeft(b.item);
      return (x == null ? 1e9 : x) - (y == null ? 1e9 : y) || a.item.name.localeCompare(b.item.name);
    });
    return '<h2>' + { soon: 'Use soon', low: 'Running low', out: 'Ran out' }[kind] + '</h2>' + (list.length ? list.map(function (v) {
      return '<button type="button" class="sh-line" data-act="open" data-id="' + esc(v.item.id) + '"><span class="sh-line-pic">' +
        P.thumb(v.shape, { color: v.color, level: v.draw.single ? v.draw.level : 1, ghost: v.draw.out }, 44) + '</span><span class="sh-grow"><b>' + esc(v.item.name) +
        '</b><span class="meta">' + esc(v.placeName + (v.amount ? ' · ' + v.amount : '')) + '</span></span>' + v.look.tags + '</button>';
    }).join('') : '<p class="empty">Nothing here now.</p>');
  }

  // ---- "+" on a shelf ----
  var KINDS = [['food', 'Food'], ['supply', 'Supply'], ['tool', 'Tool']];
  // The words in the name decide, as in Add (WTCParse.classify); a name that says nothing goes by the place.
  function kindGuess(name, p) {
    var said = P2.classify(name);
    if (said) return said;
    if (/tool/i.test(p.name)) return 'tool';
    return !p.id || locationFor(p) !== 'other' ? 'food' : 'supply';
  }
  function addHtml() {
    var p = rowFor(sheet.placeId);
    if (!p) return null;
    var kind = sheet.itemKind || kindGuess('', p);
    return '<h2>Add to ' + esc(shelvesOf(p)[sheet.shelf]) + '</h2><p class="sh-crumb">' + esc(p.name) + '</p>' +
      '<p class="sh-cap">Name</p><input type="text" id="shAddName" autocomplete="off" aria-label="Name">' +
      '<div class="sh-two"><label>How many (may be blank)<input type="number" id="shAddQty" step="any" min="0" inputmode="decimal"></label>' +
      '<label>Unit (may be blank)<input type="text" id="shAddUnit" list="units" autocomplete="off"></label></div>' +
      '<p class="sh-cap">What is it?</p><div class="sh-seg">' + KINDS.map(function (k) {
        return button('kind', k[1], k[0] === kind ? 'sh-on' : '', ' data-kind="' + k[0] + '"');
      }).join('') + '</div><div class="sh-note" role="status"></div>' +
      '<div class="sh-actions">' + button('addOne', 'Add', 'primary') + button('addMore', 'Add and another') + '</div>';
  }
  function showKind(kind) {
    Array.prototype.forEach.call($('shOverlay').querySelectorAll('[data-kind]'), function (b) {
      b.classList.toggle('sh-on', b.getAttribute('data-kind') === kind);
    });
  }
  function addLine(more) {
    var p = rowFor(sheet.placeId), box = $('shOverlay'), note = box.querySelector('.sh-note');
    var nameBox = $('shAddName'), name = nameBox.value.trim();
    note.textContent = '';
    if (!p) { closeSheet(); return; }
    if (!name) { note.textContent = 'Give it a name.'; nameBox.focus(); return; }
    var twin = S.inStock(items).filter(function (o) {
      return S.norm(o.name) === S.norm(name) && !o.expires_on && placeIdOf(o) === sheet.placeId;
    })[0];
    if (twin) {
      var v = describe(twin);
      note.innerHTML = '<p>“' + esc(twin.name) + '” is already here, on ' + esc(v.shelfName) + '.</p>' + button('open', 'Open it', '', ' data-id="' + esc(twin.id) + '"');
      return;
    }
    var qty = parseFloat($('shAddQty').value), unit = $('shAddUnit').value.trim();
    qty = isNaN(qty) || qty < 0 ? null : S.round2(qty);
    var chosen = sheet.itemKind || kindGuess(name, p), parsed = P2.parseLine(name);
    var wet = /^(fridge|freezer)$/.test(p.type) || (parsed && parsed.kind === 'wet');
    var line = { name: name, quantity: qty, unit: unit, kind: chosen === 'food' ? (wet ? 'wet' : 'dry') : chosen,
      category: chosen === 'food' && parsed ? parsed.category : '', storage_id: p.id, shelf: sheet.shelf,
      position: nextPosition(sheet.placeId, sheet.shelf), stored_location: locationFor(p) };
    // Had before: it looks the same and keeps its numbers, if it is counted the same way.
    var before = items.filter(function (o) { return S.norm(o.name) === S.norm(name); })
      .sort(function (a, b) { return M.time(b.updated_at) - M.time(a.updated_at); })[0];
    if (before) {
      if (before.category) line.category = before.category;
      if (before.shape) line.shape = before.shape;
      if (!unit) line.unit = before.unit || '';
      if (!unit || S.sameUnit(unit, before.unit)) {
        ['size_label', 'full_quantity', 'keep_quantity'].forEach(function (k) { if (before[k] != null && before[k] !== '') line[k] = before[k]; });
      }
    }
    WTC.act.add(line);
    if (!more) { closeSheet(); return; }
    nameBox.value = ''; $('shAddQty').value = ''; $('shAddUnit').value = '';
    sheet.itemKind = sheet.kindPicked ? sheet.itemKind : null;
    showKind(sheet.itemKind || kindGuess('', p));
    note.textContent = 'Added ' + name + '.';
    nameBox.focus();
  }

  // ---- a place: add, rename, shelves, remove ----
  function openPlaceSheet(id) {
    var p = id ? findPlace(id) : null;
    if (id && !p) return;
    openSheet({ kind: 'place', id: id || null, type: p ? p.type : 'cabinet', name: p ? p.name : '', named: false,
      shelves: (p ? shelvesOf(p) : NEW_SHELVES.cabinet).map(function (n, i) { return { name: n, from: p ? i : null }; }),
      dest: UNSORTED, removing: false, error: '' });
  }
  function readPlaceForm() {
    var box = $('shOverlay'), name = $('shPlaceName'), dest = $('shDest');
    if (name) sheet.name = name.value;
    if (dest) sheet.dest = dest.value;
    Array.prototype.forEach.call(box.querySelectorAll('.sh-shelfedit input'), function (input) {
      var s = sheet.shelves[+input.getAttribute('data-i')];
      if (s) s.name = input.value;
    });
  }
  // The lines a removal or a lost shelf would move.
  function linesIn(p) {
    return items.filter(function (it) { return it.storage_id === p.id || (it.status === 'in_stock' && placeIdOf(it) === p.id); });
  }
  function plural(n) { return n + (n === 1 ? ' thing' : ' things'); }
  // Where each old shelf's lines go: with their shelf, or, if it is being removed, to the nearest one above, else below.
  function shelfMap(p) {
    var old = shelvesOf(p);
    function at(from) { for (var i = 0; i < sheet.shelves.length; i++) if (sheet.shelves[i].from === from) return i; return -1; }
    return old.map(function (_, i) {
      var j;
      for (j = i; j >= 0; j--) if (at(j) !== -1) return at(j);
      for (j = i + 1; j < old.length; j++) if (at(j) !== -1) return at(j);
      return 0;
    });
  }
  function placeHtml() {
    var p = sheet.id ? findPlace(sheet.id) : null;
    if (sheet.id && !p) return null;
    var html = '<h2>' + (p ? 'Change ' + esc(p.name) : 'Add a place') + '</h2>';
    if (!p) {
      html += '<p class="sh-cap">What is it?</p><div class="sh-types">' + TYPES.map(function (t) {
        return '<button type="button" class="sh-type sh-t-' + t[0] + (t[0] === sheet.type ? ' sh-on' : '') + '" data-act="type" data-type="' + t[0] +
          '" aria-pressed="' + (t[0] === sheet.type) + '"><span aria-hidden="true">' + t[1] + '</span>' + t[2] + '</button>';
      }).join('') + '</div>';
    }
    html += '<p class="sh-cap">Name</p><input type="text" id="shPlaceName" maxlength="60" autocomplete="off" aria-label="Name" placeholder="e.g. Bathroom cabinet" value="' + esc(sheet.name) + '">' +
      '<p class="sh-cap">Shelves, top first</p>' + sheet.shelves.map(function (s, i) {
        return '<div class="sh-shelfedit"><input type="text" maxlength="40" autocomplete="off" data-i="' + i + '" aria-label="Shelf ' + (i + 1) + '" value="' + esc(s.name) + '">' +
          (sheet.shelves.length > 1 ? button('dropShelf', '✕', 'sh-icon', ' data-i="' + i + '" aria-label="Remove shelf ' + (i + 1) + '"') : '') + '</div>';
      }).join('') + button('addShelf', '＋ Add a shelf');
    if (p) {
      var map = shelfMap(p), lost = 0;
      var kept = sheet.shelves.map(function (s) { return s.from; });
      linesIn(p).forEach(function (it) { if (it.status === 'in_stock' && kept.indexOf(shelfOf(it, p)) === -1) lost++; });
      if (lost && map.length) html += '<p class="sh-hint">' + plural(lost) + ' on a removed shelf will move to the shelf next to it.</p>';
    } else {
      html += P.furniture(sheet.type, sheet.shelves.map(function (s) { return { name: s.name }; }), { state: 'preview' });
    }
    html += '<p class="sh-error" role="alert">' + esc(sheet.error) + '</p><div class="sh-actions">' + button('savePlace', p ? 'Save' : 'Add place', 'primary') + '</div>';
    if (p) {
      var count = linesIn(p).filter(function (it) { return it.status === 'in_stock'; }).length;
      var others = WTC.places().filter(function (o) { return o.id !== p.id; });
      html += '<div class="sh-remove">' + (count ? '<label>Remove this place and move its ' + plural(count) + ' to<select id="shDest">' +
        others.map(function (o) { return option(esc(o.id), esc(o.name), sheet.dest); }).join('') + option(UNSORTED, 'Unsorted', sheet.dest) + '</select></label>'
        : '<p class="sh-cap">Remove this place</p>') + button('removePlace', sheet.removing ? 'Tap again to remove' : 'Remove place', 'warm sh-wide-button') + '</div>';
    }
    return html;
  }
  function savePlace() {
    readPlaceForm();
    var p = sheet.id ? findPlace(sheet.id) : null, name = sheet.name.trim();
    if (!name) { sheet.error = 'Give the place a name.'; drawSheet(); return; }
    if (WTC.places().some(function (o) { return o.id !== sheet.id && o.name.toLowerCase() === name.toLowerCase(); })) {
      sheet.error = 'There is already a place with that name.'; drawSheet(); return;
    }
    var names = sheet.shelves.map(function (s, i) { return s.name.trim() || 'Shelf ' + (i + 1); });
    if (!p) {
      var sort = WTC.state.storage.reduce(function (max, o) { return Math.max(max, o.sort || 0); }, 0) + 10, id = U.newUuid();
      WTC.state.storage.push({ id: id, name: name, type: sheet.type, shelves: names, sort: sort, synced: false, dirty: true,
        updated_at: WTC.nowIso() });
      WTC.persist();
      closeSheet();
      openPlace(id);
      return;
    }
    var map = shelfMap(p);
    linesIn(p).forEach(function (it) {
      var was = shelfOf(it, p), next = map[was];
      if (next !== was && next !== it.shelf) { it.shelf = next; WTC.touch(it); }
    });
    p.name = name;
    p.shelves = names;
    WTC.touch(p);
    WTC.persist();
    closeSheet();
    WTC.emit('pantry');
  }
  function removePlace() {
    readPlaceForm();
    var p = findPlace(sheet.id);
    if (!p) { closeSheet(); return; }
    if (!sheet.removing) { sheet.removing = true; sheet.error = ''; drawSheet(); return; }
    var dest = sheet.dest === UNSORTED ? null : findPlace(sheet.dest);
    // Tried on copies first: a line that cannot join the same thing over there stops the whole removal.
    var copy = items.map(function (it) { return Object.assign({}, it); }), byId = {}, changes = [], stuck = [];
    copy.forEach(function (c) { byId[c.id] = c; });
    var shelf = dest ? defaultShelf(dest) : 0, position = nextPosition(dest ? dest.id : UNSORTED, shelf), places = WTC.places();
    linesIn(p).forEach(function (line) {
      var r = S.moveLine(byId[line.id], { place: dest, shelf: shelf, position: position++ }, copy, places);
      if (!r.ok) { stuck.push(line.name); return; }
      r.changes.forEach(function (c) { Object.assign(byId[c.id], c.set); changes.push(c); });
    });
    if (stuck.length) {
      sheet.removing = false;
      sheet.error = 'Not removed. These are also over there, counted differently: ' + stuck.join(', ') + '. Count them the same way, or choose another place.';
      drawSheet();
      return;
    }
    // Never sent and not a starting place: nothing to delete on the server.
    if (!p.synced && !S.STARTING_PLACES.some(function (s) { return s.id === p.id; })) WTC.state.storage.splice(WTC.state.storage.indexOf(p), 1);
    else { p.removed = true; WTC.touch(p); }
    closeSheet();
    openHome();
    WTC.act.apply(changes);
  }
  function placeAction(act, b) {
    readPlaceForm();
    sheet.error = '';
    if (act !== 'removePlace') sheet.removing = false;
    if (act === 'type') {
      var names = sheet.shelves.map(function (s) { return s.name; }).join('|');
      var untouched = names === NEW_SHELVES[sheet.type].join('|');
      sheet.type = b.getAttribute('data-type');
      if (untouched) sheet.shelves = NEW_SHELVES[sheet.type].map(function (n) { return { name: n, from: null }; });
    } else if (act === 'addShelf') sheet.shelves.push({ name: 'Shelf ' + (sheet.shelves.length + 1), from: null });
    else if (act === 'dropShelf') sheet.shelves.splice(+b.getAttribute('data-i'), 1);
    else if (act === 'savePlace') { savePlace(); return; }
    else if (act === 'removePlace') { removePlace(); return; }
    drawSheet();
  }

  // ---- the panel that lies over the page ----
  // What has been typed into the details form and not saved stays through a redraw.
  function unsaved(box) {
    return Array.prototype.filter.call(box.querySelectorAll('[data-f]'), function (e) {
      if (e.type === 'checkbox') return e.checked !== e.defaultChecked;
      if (e.tagName === 'SELECT') return !e.options[e.selectedIndex].defaultSelected;
      return e.value !== e.defaultValue;
    });
  }
  function drawSheet() {
    if (!sheet) return;
    var over = $('shOverlay'), old = over.querySelector('.sh-sheet'), top = old ? old.scrollTop : 0, typed = unsaved(over);
    var html = sheet.kind === 'thing' ? thingHtml() : sheet.kind === 'add' ? addHtml() : sheet.kind === 'place' ? placeHtml() : listHtml();
    if (html == null) { closeSheet(); return; }
    over.innerHTML = '<div class="sh-sheet" role="dialog" aria-modal="true">' + button('close', '✕', 'sh-close', ' aria-label="Close"') + html + '</div>';
    typed.forEach(function (e) {
      var now = over.querySelector('[data-f="' + e.getAttribute('data-f') + '"]');
      if (now && e.type === 'checkbox') now.checked = e.checked;
      else if (now) now.value = e.value;
    });
    over.hidden = false;
    over.firstChild.scrollTop = top;
  }
  function openSheet(next) {
    $('shOverlay').innerHTML = '';
    sheet = next;
    drawSheet();
  }
  function closeSheet() {
    sheet = null;
    $('shOverlay').hidden = true;
    $('shOverlay').innerHTML = '';
  }
  function openThing(id) {
    var it = WTC.find(id);
    if (it) openSheet({ kind: 'thing', id: id, wasHere: it.status === 'in_stock', details: false, error: '' });
  }
  function typingInSheet() {
    var a = document.activeElement;
    return !!a && $('shOverlay').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  }

  // ---- which screen ----
  function hashScreen() {
    var h = (location.hash || '').replace(/^#/, '');
    if (h.indexOf('place/') === 0) return { view: 'place', placeId: decodeURIComponent(h.slice(6)) };
    if (h === 'check') return { view: 'check', placeId: null };
    if (h === 'shelves' || h === '') return { view: 'home', placeId: null };
    return null;
  }
  function go(next, hash) {
    screen = next;
    closeSheet();
    if (hash != null && location.hash !== '#' + hash) location.hash = hash;
    if (WTC.isShown('shelves')) draw(); else WTC.showTab('shelves');
    root.scrollTo(0, 0);
  }
  function openHome() { go({ view: 'home', placeId: null }, 'shelves'); }
  function openPlace(id) { go({ view: 'place', placeId: id }, 'place/' + encodeURIComponent(id)); }
  function openCheck() { go({ view: 'check', placeId: null }, 'check'); }
  root.addEventListener('hashchange', function () {
    var next = hashScreen();
    if (next && (next.view !== screen.view || next.placeId !== screen.placeId)) go(next);
  });

  // ---- wiring ----
  $('tab-shelves').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var act = b.getAttribute('data-act'), row = b.closest('.sh-question');
    if (b.classList.contains('sh-cell')) {
      var id = b.getAttribute('data-id');
      if (!(hooks.tap && hooks.tap(id, b, e) === true)) openThing(id);
    } else if (row) {
      var it = WTC.find(row.getAttribute('data-id'));
      if (it && act === 'yes') WTC.act.keep(it);
      else if (it && act === 'finish') WTC.act.finish(it);
      else if (it && act === 'toss') WTC.act.toss(it);
    } else if (act === 'add') {
      openSheet({ kind: 'add', placeId: screen.placeId, shelf: +b.getAttribute('data-shelf'), itemKind: null, kindPicked: false });
      if ($('shAddName')) $('shAddName').focus();
    } else if (act === 'addPlace') openPlaceSheet(null);
    else if (act === 'editPlace') openPlaceSheet(screen.placeId);
    else if (act === 'check') openCheck();
    else if (act === 'sum') openSheet({ kind: 'list', filter: b.getAttribute('data-kind') });
    else if (act === 'clearFind') { query = ''; $('shSearch').value = ''; draw(); }
  });
  $('shOverlay').addEventListener('click', function (e) {
    if (e.target === this) { closeSheet(); return; }
    var b = e.target.closest('button');
    if (!b || !sheet) return;
    var act = b.getAttribute('data-act'), typed = document.activeElement;
    // A number typed and not left yet counts before the button does (old iPads keep the focus).
    if (typed && typed !== b && typed.classList && typed.classList.contains('sh-num')) typed.blur();
    if (!sheet) return;
    if (act === 'close') closeSheet();
    else if (act === 'open') openThing(b.getAttribute('data-id'));
    else if (sheet.kind === 'thing') thingAction(act, b);
    else if (sheet.kind === 'place') placeAction(act, b);
    else if (sheet.kind === 'add') {
      if (act === 'kind') { sheet.itemKind = b.getAttribute('data-kind'); sheet.kindPicked = true; showKind(sheet.itemKind); }
      else if (act === 'addOne' || act === 'addMore') addLine(act === 'addMore');
    }
  });
  $('shOverlay').addEventListener('change', function (e) {
    var input = e.target;
    if (!sheet || sheet.kind !== 'thing' || !input.classList.contains('sh-num')) return;
    var n = parseFloat(input.value);
    setNumber(input.getAttribute('data-key'), isNaN(n) || n < 0 ? null : n);
    drawSheet();
  });
  $('shOverlay').addEventListener('input', function (e) {
    if (!sheet || sheet.kind !== 'add' || e.target.id !== 'shAddName' || sheet.kindPicked) return;
    var p = rowFor(sheet.placeId);
    if (p) showKind(kindGuess(e.target.value, p));
  });
  document.addEventListener('keydown', function (e) {
    if (!sheet) return;
    if (e.key === 'Escape' || e.key === 'Esc') closeSheet();
    else if (e.key === 'Enter' && sheet.kind === 'add' && e.target.tagName === 'INPUT') { e.preventDefault(); addLine(false); }
    else if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('sh-num')) e.target.blur();
  });
  $('shSearch').addEventListener('input', function () { query = this.value.trim(); drawHome(); WTC.emit('shelves'); });
  // The Shelves tab always goes to the house.
  document.querySelector('.tab[data-tab="shelves"]').addEventListener('click', openHome);

  WTC.on('tab:shelves', draw);
  WTC.on('pantry', function () {
    draw();
    if (sheet && (sheet.kind === 'thing' || sheet.kind === 'list') && !typingInSheet()) drawSheet();
  });
  screen = hashScreen() || screen;

  WTC.shelves = {
    hooks: hooks,
    current: function () {
      return { view: screen.view, placeId: screen.placeId, place: screen.placeId && screen.placeId !== UNSORTED ? findPlace(screen.placeId) : null, query: query };
    },
    openHome: openHome, openPlace: openPlace, openThing: openThing, render: draw,
    linesOn: linesOn, placeIdOf: function (it) { return placeIdOf(it); }, shelfOf: shelfOf, nextPosition: nextPosition,
    describe: function (it, usage, places) { return describe(it, usage, places); }
  };
})(window);
