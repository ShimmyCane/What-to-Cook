/* Mockup of the visual inventory: Shelves (house and one place), the item panel, Arrange, List, New place.
 * Changes live in memory only; reloading starts again. Not part of the app.
 * The address picks the screen: #house  #house?q=batt  #unit/fridge  #unit/fridge?item=milk
 * #unit/pantry?arrange=coffee  #list  #house?add=1 */
(function () {
  'use strict';
  var places = window.MOCK.places, items = window.MOCK.items, sprite = window.Sprites.sprite, size = window.Sprites.size;
  var view = document.getElementById('view'), overlay = document.getElementById('overlay');
  var arranging = false, picked = null, undo = [], query = '', filter = 'all', sort = { key: 'n', dir: 1 };

  // How many of a shape sit side by side, and how many are drawn before "×N".
  var BLOCK = { roll: [6, 12], towel: [6, 6], can: [3, 6], apple: [4, 8], tub: [3, 6], battery: [8, 8], lemon: [4, 4],
    carrot: [6, 6], bulb: [4, 4], tissue: [2, 4], sponge: [3, 6], carton: [3, 3], pouch: [3, 3], box: [3, 3], flashlight: [3, 3] };

  function find(id) { return items.filter(function (i) { return i.id === id; })[0]; }
  function place(id) { return places.filter(function (p) { return p.id === id; })[0]; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function quarters(q) {
    var n = Math.round(q * 4) / 4, w = Math.floor(n), f = n - w, mark = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '';
    return (w || !mark ? String(w) : '') + mark;
  }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function level(i) { return i.full ? i.q / i.full : i.q; }

  function state(i) {
    if (i.q <= 0) return 'out';
    if (i.d != null && i.d < 0) return 'past';
    if (i.d != null && i.d <= 3) return 'soon';
    if (i.kind === 'durable') return '';
    if (i.full) return level(i) <= 0.25 ? 'low' : '';
    if (i.keep > 1) return i.q / i.keep <= 0.34 ? 'low' : '';
    return i.q <= 0.25 ? 'low' : '';
  }
  function amount(i) {
    if (i.q <= 0) return 'out';
    if (i.kind === 'durable') return i.q > 1 ? '× ' + i.q : 'here';
    if (i.s === 'eggs') return i.q + ' of ' + i.keep;
    if (i.full) return pct(level(i));
    if (i.keep > 1) return quarters(i.q) + ' of ' + i.keep;
    return i.q < 1 ? pct(i.q) : '× ' + quarters(i.q);
  }
  function tag(i) {
    var s = state(i);
    if (s === 'soon') return '<b class="tag soon">' + i.d + (i.d === 1 ? ' day' : ' days') + '</b>';
    if (s === 'past') return '<b class="tag soon">past</b>';
    if (s === 'out') return '<b class="tag out">out</b>';
    if (s === 'low') return '<b class="tag low">low</b>';
    return '';
  }

  // The picture of one line: whole ones full, the last one part full, outlines up to the number to keep.
  function art(i, scale) {
    var block = BLOCK[i.s] || [3, 3], list = [], k;
    if (i.s === 'eggs') list = [{ count: i.q, ghost: false }];
    else if (i.full) list = [i.q > 0 ? { level: level(i) } : { ghost: true }];
    else {
      var whole = Math.floor(i.q + 1e-6), part = i.q - whole;
      for (k = 0; k < whole; k++) list.push({ level: 1 });
      if (part > 0.01) list.push({ level: part });
      for (k = list.length; k < Math.ceil(i.keep || 0); k++) list.push({ ghost: true });
      if (!list.length) list.push({ ghost: true });
    }
    var more = list.length > block[1], shown = list.slice(0, block[1]);
    var cols = Math.min(block[0], shown.length), rows = Math.ceil(shown.length / cols), dim = size(i.s);
    var fit = Math.min(1, 80 / (rows * dim[1] + (rows - 1) * 2)) * (scale || 1);
    var wide = Math.ceil(cols * Math.round(dim[0] * fit) + (cols - 1) * 2 * (scale || 1));
    var html = shown.map(function (o) {
      return sprite(i.s, { color: i.c, level: o.level, ghost: o.ghost, count: o.count, scale: fit });
    }).join('');
    return { width: wide, html: '<span class="stack" style="width:' + wide + 'px">' + html + '</span>' + (more ? '<i class="more">×' + quarters(i.q) + '</i>' : '') };
  }

  function hit(i) { return query && i.n.toLowerCase().indexOf(query) !== -1; }
  function cell(i) {
    var a = art(i), cls = 'cell ' + state(i) + (query ? (hit(i) ? ' hit' : ' dim') : '') + (picked === i.id ? ' picked' : '');
    return '<button type="button" class="' + cls + '" data-id="' + i.id + '" style="width:' + Math.max(78, a.width + 8) + 'px" aria-label="' + esc(i.n + ', ' + amount(i)) + '">' +
      '<span class="art"><span class="pic">' + a.html + tag(i) + '</span></span><span class="label"><span class="n">' + esc(i.n) + '</span><span class="q">' + amount(i) + '</span></span></button>';
  }
  function on(p, sh) { return items.filter(function (i) { return i.st === p && i.sh === sh; }); }

  // ---- the house: every place in miniature ----
  function counts(list) {
    var c = { soon: 0, low: 0, out: 0 };
    list.forEach(function (i) { var s = state(i); if (s === 'past') s = 'soon'; if (c[s] != null) c[s]++; });
    return c;
  }
  function chips(c) {
    return (c.soon ? '<b class="tag soon">' + c.soon + ' use soon</b>' : '') + (c.low ? '<b class="tag low">' + c.low + ' low</b>' : '') +
      (c.out ? '<b class="tag out">' + c.out + ' out</b>' : '') || '<b class="tag ok">all good</b>';
  }
  function miniature(p) {
    var mine = items.filter(function (i) { return i.st === p.id; });
    var found = query ? mine.filter(hit) : [];
    var shelves = p.shelves.map(function (_, sh) {
      return '<span class="mshelf">' + on(p.id, sh).map(function (i) {
        var a = art(i, 0.42);
        return '<span class="m ' + state(i) + (hit(i) ? ' hit' : '') + '">' + a.html + '</span>';
      }).join('') + '</span>';
    }).join('');
    return '<a class="place t-' + p.type + (query && !found.length ? ' faded' : '') + '" href="#unit/' + p.id + '">' +
      '<span class="mini">' + shelves + '</span>' +
      '<span class="pname">' + p.icon + ' ' + esc(p.name) + '</span>' +
      (found.length ? '<span class="found">' + found.map(function (i) { return esc(i.n) + ' · ' + amount(i) + ' · ' + esc(p.shelves[i.sh]); }).join('<br>') + '</span>'
        : '<span class="chiprow">' + chips(counts(mine)) + '</span>') + '</a>';
  }
  function house() {
    var all = counts(items);
    view.innerHTML = '<label class="search"><span aria-hidden="true">🔎</span><input id="q" type="search" placeholder="Do we have…?" aria-label="Do we have it?" value="' + esc(query) + '"></label>' +
      '<p class="summary">' + (query ? '<span>' + items.filter(hit).length + ' found</span>' : '<b class="tag soon">' + all.soon + ' use soon</b><b class="tag low">' + all.low + ' low</b><b class="tag out">' + all.out + ' out</b>') + '</p>' +
      '<div class="houseGrid">' + places.map(miniature).join('') +
      '<button type="button" class="place newPlace" data-act="addPlace"><span class="plus">＋</span><span class="pname">Add a place</span><span class="chiprow">cabinet, drawer, box…</span></button></div>';
    var input = document.getElementById('q');
    input.addEventListener('input', function () {
      query = input.value.trim().toLowerCase();
      house();
      var again = document.getElementById('q'); again.focus(); again.setSelectionRange(again.value.length, again.value.length);
    });
  }

  // ---- one place, shelf by shelf ----
  function unit(id) {
    var p = place(id) || places[0];
    var bar = arranging
      ? '<div class="banner"><span class="grow">' + (picked ? 'Tap a shelf to put <b>' + esc(find(picked).n) + '</b> there.' : 'Drag a thing, or tap it and then a shelf.') + '</span>' +
        '<button type="button" data-act="undo"' + (undo.length ? '' : ' disabled') + '>↶ Undo</button><button type="button" class="primary" data-act="done">Done</button></div>' : '';
    view.innerHTML = '<div class="unitHead"><a class="back" href="#house" aria-label="All places">‹</a><h2>' + p.icon + ' ' + esc(p.name) + '</h2>' +
      (arranging ? '' : '<button type="button" data-act="arrange">✥ Arrange</button>') + '</div>' + bar +
      '<div class="furniture t-' + p.type + (arranging ? ' arranging' : '') + '">' + p.shelves.map(function (name, sh) {
        return '<section class="shelf"><div class="shelfHead"><h3>' + esc(name) + '</h3>' +
          (arranging ? (picked ? '<button type="button" class="drop" data-st="' + p.id + '" data-sh="' + sh + '">⤓ Put here</button>' : '') : '<button type="button" class="add" aria-label="Add to ' + esc(name) + '">＋</button>') +
          '</div><div class="row" data-st="' + p.id + '" data-sh="' + sh + '">' + on(p.id, sh).map(cell).join('') + '</div></section>';
      }).join('') + '</div>' +
      (arranging ? '<div class="tray"><span>Move to another place:</span>' + places.filter(function (x) { return x.id !== p.id; }).map(function (x) {
        return '<button type="button" data-place="' + x.id + '">' + x.icon + ' ' + esc(x.name) + '</button>';
      }).join('') + '</div>' : '<p class="hint">Tap a thing to see it. Dashed outline: how many are missing from what you like to keep.</p>');
  }

  // ---- the list: the same lines as a table ----
  function where(i) { var p = place(i.st); return p.name + ' · ' + p.shelves[i.sh]; }
  var KEYS = {
    n: function (i) { return i.n.toLowerCase(); }, where: where,
    amount: function (i) { return i.kind === 'durable' ? 9 : i.q / (i.keep || i.full || 1); },
    keep: function (i) { return i.keep || 0; }, d: function (i) { return i.d == null ? 1e9 : i.d; }
  };
  var FILTERS = {
    all: ['All', function () { return true; }], soon: ['Use soon', function (i) { return /soon|past/.test(state(i)); }],
    low: ['Low or out', function (i) { return /low|out/.test(state(i)); }], food: ['Food', function (i) { return i.kind === 'food'; }],
    supply: ['Supplies', function (i) { return i.kind === 'supply'; }], durable: ['Tools', function (i) { return i.kind === 'durable'; }]
  };
  function list() {
    var rows = items.filter(FILTERS[filter][1]).slice().sort(function (a, b) {
      var x = KEYS[sort.key](a), y = KEYS[sort.key](b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
    function th(key, text, cls) {
      return '<th class="' + (cls || '') + '"><button type="button" data-sort="' + key + '">' + text + (sort.key === key ? (sort.dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
    }
    view.innerHTML = '<div class="filters">' + Object.keys(FILTERS).map(function (k) {
      return '<button type="button" class="chip' + (filter === k ? ' on' : '') + '" data-filter="' + k + '">' + FILTERS[k][0] + ' <small>' + items.filter(FILTERS[k][1]).length + '</small></button>';
    }).join('') + '</div><table><thead><tr><th></th>' + th('n', 'Thing') + th('where', 'Where') + th('amount', 'Amount') + th('keep', 'Keep', 'wide') + th('d', 'Use by', 'wide') + '</tr></thead><tbody>' +
      rows.map(function (i) {
        var frac = i.kind === 'durable' ? null : Math.max(0, Math.min(1, i.q / (i.full || i.keep || 1)));
        return '<tr data-id="' + i.id + '"><td class="thumb">' + sprite(i.s, { color: i.c, level: Math.min(1, level(i)), ghost: i.q <= 0, count: i.q, scale: i.s === 'eggs' ? 0.45 : 40 / Math.max(72, size(i.s)[1]) }) + '</td>' +
          '<td><b>' + esc(i.n) + '</b> ' + tag(i) + '</td><td class="where">' + esc(place(i.st).name) + '<small>' + esc(place(i.st).shelves[i.sh]) + '</small></td>' +
          '<td>' + amount(i) + (frac == null ? '' : '<span class="bar ' + state(i) + '"><i style="width:' + Math.round(frac * 100) + '%"></i></span>') + '</td>' +
          '<td class="wide">' + (i.keep || '–') + '</td><td class="wide">' + (i.d == null ? '–' : i.d + (i.d === 1 ? ' day' : ' days')) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---- panels ----
  function sheet(html) { overlay.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><button type="button" class="close" data-act="close" aria-label="Close">✕</button>' + html + '</div>'; overlay.hidden = false; }
  function closeSheet() { overlay.hidden = true; overlay.innerHTML = ''; }
  function itemSheet(id) {
    var i = find(id); if (!i) return;
    var single = i.s !== 'eggs' && i.kind !== 'durable' && (i.full || (!i.keep && i.q <= 1));
    var big = i.full || single
      ? sprite(i.s, { color: i.c, level: level(i), ghost: i.q <= 0, scale: 150 / Math.max(72, size(i.s)[1]) })
      : '<span class="bigStack">' + art(i).html + '</span>';
    var control = i.kind === 'durable' ? '' : single
      ? '<p class="cap">How full?</p><div class="seg">' + [[0, 'Empty'], [0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1, 'Full']].map(function (o) {
          var now = Math.round(level(i) * 4) / 4 === o[0];
          return '<button type="button" class="' + (now ? 'on' : '') + '" data-level="' + o[0] + '">' + o[1] + '</button>';
        }).join('') + '</div>'
      : '<div class="pair">' + stepper('How many?', 'q', quarters(i.q)) + stepper('Keep on hand', 'keep', i.keep || 0) + '</div>';
    sheet('<div class="itemTop"><div class="big">' + big + '</div><div><h2>' + esc(i.n) + '</h2><p class="crumb">' + esc(where(i).replace(' · ', ' › ')) + '</p><p>' + tag(i) + ' <span class="amt">' + amount(i) + '</span></p>' +
      '<p class="facts">' + (i.d != null ? 'Use by: in ' + i.d + (i.d === 1 ? ' day' : ' days') + '<br>' : '') + (i.kind === 'durable' ? 'Stays. No date, no amount.' : 'Checked today') + '</p></div></div>' + control +
      '<div class="actions">' + (i.kind === 'durable' ? '<button type="button" class="primary">Lend out</button>' : '<button type="button" class="primary" data-act="used">Used some</button><button type="button">🛒 Add to list</button>') +
      '<button type="button" data-act="move">✥ Move</button><button type="button">✎ Details</button></div>');
    overlay.dataset.item = id;
  }
  function stepper(label, key, value) {
    return '<div><p class="cap">' + label + '</p><div class="stepper"><button type="button" data-step="' + key + '" data-by="-1" aria-label="Less">−</button><b>' + value + '</b><button type="button" data-step="' + key + '" data-by="1" aria-label="More">＋</button></div></div>';
  }
  function placeSheet() {
    var types = [['fridge', '🧊', 'Fridge'], ['freezer', '❄️', 'Freezer'], ['pantry', '🥫', 'Pantry'], ['cabinet', '🚪', 'Cabinet'], ['closet', '🧺', 'Closet'], ['rack', '🪜', 'Shelf rack'], ['drawer', '🗄️', 'Drawers'], ['box', '📦', 'Box']];
    sheet('<h2>Add a place</h2><p class="cap">What is it?</p><div class="types">' + types.map(function (t) {
      return '<button type="button" class="t-' + t[0] + (t[0] === 'cabinet' ? ' on' : '') + '"><span>' + t[1] + '</span>' + t[2] + '</button>';
    }).join('') + '</div><p class="cap">Name</p><input type="text" value="Bathroom cabinet" aria-label="Name"><p class="cap">Shelves</p><div class="stepper"><button type="button">−</button><b>3</b><button type="button">＋</button></div>' +
      '<div class="furniture t-cabinet preview"><section class="shelf"><div class="row"></div></section><section class="shelf"><div class="row"></div></section><section class="shelf"><div class="row"></div></section></div>' +
      '<div class="actions"><button type="button" class="primary" data-act="close">Add place</button></div>');
  }

  // ---- moving things ----
  function move(id, st, sh, beforeId) {
    var i = find(id), from = items.indexOf(i);
    undo.push({ id: id, st: i.st, sh: i.sh, at: from });
    items.splice(from, 1);
    i.st = st; i.sh = sh;
    var at = beforeId && beforeId !== id ? items.indexOf(find(beforeId)) : -1;
    if (at < 0) items.push(i); else items.splice(at, 0, i);
    picked = null;
  }
  function undoMove() {
    var u = undo.pop(); if (!u) return;
    var i = find(u.id);
    items.splice(items.indexOf(i), 1);
    i.st = u.st; i.sh = u.sh;
    items.splice(u.at, 0, i);
  }

  var drag = null, dragged = false;
  view.addEventListener('pointerdown', function (e) {
    var c = arranging && e.target.closest('.cell');
    if (c) drag = { id: c.dataset.id, x: e.clientX, y: e.clientY, el: c, ghost: null };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    if (!drag.ghost) {
      drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('flying'); document.body.appendChild(drag.ghost);
      drag.el.classList.add('left');
    }
    drag.ghost.style.left = e.clientX - drag.el.offsetWidth / 2 + 'px';
    drag.ghost.style.top = e.clientY - 70 + 'px';
    drag.py = e.clientY;
    if (!drag.scrolling) { drag.scrolling = true; edgeScroll(); }
  });
  // Held near the top or bottom edge, the page scrolls, so a far shelf can be reached on a phone.
  function edgeScroll() {
    if (!drag || !drag.ghost) return;
    var by = drag.py < 110 ? -12 : drag.py > window.innerHeight - 70 ? 12 : 0;
    if (by) window.scrollBy(0, by);
    window.requestAnimationFrame(edgeScroll);
  }
  function drop(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.ghost) return;
    d.ghost.remove();
    dragged = true;
    var under = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY);
    var row = under && under.closest('.row[data-st]'), other = under && under.closest('[data-place]'), before = under && under.closest('.cell');
    if (row) move(d.id, row.dataset.st, +row.dataset.sh, before && before.dataset.id);
    else if (other) move(d.id, other.dataset.place, 0);
    draw();
    setTimeout(function () { dragged = false; }, 0);
  }
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);

  view.addEventListener('click', function (e) {
    if (dragged) return;
    var b = e.target.closest('button'), row = e.target.closest('.row[data-st], .drop[data-st]');
    if (b && b.dataset.act === 'addPlace') return placeSheet();
    if (b && b.dataset.act === 'arrange') { arranging = true; return draw(); }
    if (b && b.dataset.act === 'done') { arranging = false; picked = null; undo = []; return draw(); }
    if (b && b.dataset.act === 'undo') { undoMove(); return draw(); }
    if (b && b.dataset.sort) { sort = { key: b.dataset.sort, dir: sort.key === b.dataset.sort ? -sort.dir : 1 }; return draw(); }
    if (b && b.dataset.filter) { filter = b.dataset.filter; return draw(); }
    if (arranging) {
      if (b && b.dataset.place && picked) { move(picked, b.dataset.place, 0); return draw(); }
      var c = e.target.closest('.cell');
      if (picked && row && (!c || c.dataset.id !== picked)) { move(picked, row.dataset.st, +row.dataset.sh, c && c.dataset.id); return draw(); }
      if (c) { picked = picked === c.dataset.id ? null : c.dataset.id; return draw(); }
      return;
    }
    var hitEl = e.target.closest('.cell, tr[data-id]');
    if (hitEl) itemSheet(hitEl.dataset.id);
  });

  overlay.addEventListener('click', function (e) {
    var b = e.target.closest('button'), i = find(overlay.dataset.item);
    if (e.target === overlay || (b && b.dataset.act === 'close')) return closeSheet();
    if (!b || !i) return;
    if (b.dataset.level != null) i.q = +b.dataset.level * (i.full || 1);
    else if (b.dataset.step) i[b.dataset.step] = Math.max(0, (i[b.dataset.step] || 0) + +b.dataset.by);
    else if (b.dataset.act === 'used') i.q = Math.max(0, Math.round((i.q - (i.full ? i.full / 4 : i.q > 1 ? 1 : 0.25)) * 100) / 100);
    else if (b.dataset.act === 'move') { closeSheet(); arranging = true; picked = i.id; location.hash = '#unit/' + i.st; return draw(); }
    else return;
    itemSheet(i.id); draw();
  });

  // ---- which screen ----
  function route() {
    var parts = location.hash.replace('#', '').split('?'), path = parts[0].split('/'), params = new URLSearchParams(parts[1] || '');
    return { screen: path[0] || 'house', id: path[1], params: params };
  }
  function draw() {
    var r = route();
    document.querySelectorAll('.tab[data-tab]').forEach(function (t) { t.classList.toggle('on', t.dataset.tab === (r.screen === 'list' ? 'list' : 'house')); });
    if (r.screen === 'unit') unit(r.id); else if (r.screen === 'list') list(); else house();
  }
  function go() {
    var r = route();
    closeSheet();
    query = (r.params.get('q') || '').toLowerCase();
    if (r.params.get('arrange')) { arranging = true; picked = r.params.get('arrange'); }
    draw();
    if (r.params.get('item')) itemSheet(r.params.get('item'));
    if (r.params.get('add')) placeSheet();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { if (!picked) { arranging = false; undo = []; } go(); });
  go();
})();
