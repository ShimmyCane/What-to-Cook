/* What to Make — Arrange: moving things on and between shelves.
 *
 * A place's screen gets an Arrange button. In Arrange mode a thing is dragged, or tapped and then a shelf (or
 * another thing, whose spot it takes) or a place button. Undo goes back several steps; Done leaves. Outside
 * Arrange mode nothing here acts, so scrolling never moves anything. It uses the hooks listed at the top of
 * js/shelves.js. A move is WTCStock.moveLine then WTC.act.apply, never the ledger. Order on a shelf is kept in
 * position.
 *
 * Old iPads and iPhones (iOS 12) have no Pointer Events and no touch-action: fingers are followed with touch
 * events, a mouse with pointer events (mouse events where there are none). */
(function (root) {
  'use strict';
  var SLOP = 8;       // a finger or mouse may wander this far and it is still a tap
  var KEPT = 30;      // steps Undo remembers

  // ---- what needs no page (tests/arrange.test.js) ----
  function posOf(it) { return +it.position || 0; }

  // lines: the others on the shelf, in the order drawn. index: how many of them are to come before.
  // -> { position, changes }. Neighbours get a new position only where there is no room between two.
  function spot(lines, index) {
    var prev = lines[index - 1], next = lines[index];
    if (!prev) return { position: next ? posOf(next) - 1 : 1, changes: [] };
    if (!next) return { position: posOf(prev) + 1, changes: [] };
    if (posOf(next) - posOf(prev) > 0.001) return { position: (posOf(prev) + posOf(next)) / 2, changes: [] };
    // No room: push those after up, or those before down.
    function push(list, first, step) {
      var at = first, changes = [], ended = 0, i;
      for (i = 0; i < list.length && (step > 0 ? posOf(list[i]) <= at : posOf(list[i]) >= at); i++) {
        at += step;
        if (list[i].status !== 'in_stock') ended++;
        changes.push({ id: list[i].id, set: { position: at }, was: { position: posOf(list[i]) } });
      }
      return { position: first, changes: changes, ended: ended };
    }
    var up = push(lines.slice(index), posOf(prev) + 1, 1), down = push(lines.slice(0, index).reverse(), posOf(next) - 1, -1);
    // Whichever leaves more alone, finished lines first: their last change is the day they show as finished.
    var best = down.ended < up.ended || (down.ended === up.ended && down.changes.length < up.changes.length) ? down : up;
    return { position: best.position, changes: best.changes };
  }

  // Onto another thing: take its spot. Further along the same shelf that means after it, otherwise before it.
  // -> how many of the others come first; null = onto itself.
  function onThing(ids, moved, target) {
    if (moved === target) return null;
    var from = ids.indexOf(moved), to = ids.indexOf(target);
    return ids.filter(function (id) { return id !== moved; }).indexOf(target) + (from !== -1 && from < to ? 1 : 0);
  }

  // Between things, from where they are drawn: before the first that is further on, the way one reads.
  function indexAt(boxes, x, y) {
    var i;
    for (i = 0; i < boxes.length; i++) {
      if (y < boxes[i].top || (y <= boxes[i].bottom && x < (boxes[i].left + boxes[i].right) / 2)) return i;
    }
    return boxes.length;
  }

  // What a move changes: WTCStock.moveLine, plus room made on the shelf.
  // to: { place: a row or null, shelf, lines: the others on that shelf in order, index }
  function plan(S, item, to, items, places) {
    var room = spot(to.lines, to.index);
    var r = S.moveLine(item, { place: to.place, shelf: to.shelf, position: room.position }, items, places);
    if (r.ok && !r.into) r.changes = r.changes.concat(room.changes);     // joined to another line: no room needed
    return r;
  }

  function counted(unit) {
    var u = String(unit || '').split('(')[0].trim();
    return u ? 'in “' + u + '”' : 'without a unit';
  }
  // Why a move was refused, in plain words. other: the line in the way; where: the place (and shelf) it is on.
  function refusal(why, item, other, where) {
    var start = 'Not moved. “' + other.name + '” is already in ' + where;
    if (why === 'count') {
      return start + ', and ' + (item.quantity == null ? 'this one' : 'that one') + ' has no count, so the total is unknown. Count it first.';
    }
    return start + ', counted ' + counted(other.unit) + '. This one is counted ' + counted(item.unit) +
      ', and nothing is converted. Count them the same way first.';
  }

  // True while every line still says what the move wrote: undoing it then cannot wipe out a later change.
  function untouched(changes, find) {
    return changes.every(function (c) {
      var it = find(c.id);
      return !!it && Object.keys(c.set).every(function (k) {
        var now = it[k], wrote = c.set[k];
        if (wrote == null) return now == null;
        return typeof wrote === 'number' ? now != null && +now === wrote : now === wrote;
      });
    });
  }

  var api = { spot: spot, onThing: onThing, indexAt: indexAt, plan: plan, refusal: refusal, untouched: untouched };
  root.WTCArrange = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.WTC || !root.WTC.shelves || !root.document) return;

  // ---- the page ----
  var WTC = root.WTC, S = root.WTCStock, doc = root.document, esc = root.Sprites.esc;
  var shelves = WTC.shelves, box = WTC.$('shPlace');
  var UNSORTED = 'unsorted';
  var ICONS = { fridge: '🧊', freezer: '❄️', pantry: '🥫', cabinet: '🚪', closet: '🧺', rack: '🧰', drawer: '🗄️', box: '📦', attic: '🏚️', shed: '🌱' };
  var NAME_ICONS = [[/sink|clean|laundry/i, '🧽'], [/medicine|first aid/i, '💊'], [/tool|workshop/i, '🔧'], [/craft|sewing/i, '✂️']];
  var POINTER = !!root.PointerEvent;

  var on = null;       // the place being arranged (its id, or 'unsorted'); null = not arranging
  var picked = null;   // the thing in hand after a tap
  var steps = [];      // what Undo puts back, newest last: { name, changes }
  var said = null;     // { text, bad, id (a line to light up) }: what just happened
  var drag = null;
  var touchAt = 0, scrolledAt = 0, tapped = { id: null, at: 0 }, eatClick = false;

  function all(within, selector) { return Array.prototype.slice.call(within.querySelectorAll(selector)); }
  function idOf(cell) { return cell.getAttribute('data-id'); }
  function cellOf(id) { return all(box, '.sh-cell').filter(function (c) { return idOf(c) === id; })[0] || null; }
  function placeRow(id) { return WTC.places().filter(function (p) { return p.id === id; })[0] || null; }
  function shelfNow(it, placeId) { var p = placeRow(placeId); return p ? shelves.shelfOf(it, p) : 0; }
  function named(it) { return '“' + it.name + '”'; }
  function whereIs(v) { return v.placeName + (v.place ? ', ' + v.shelfName : ''); }
  function iconOf(p) {
    var byName = NAME_ICONS.filter(function (n) { return n[0].test(p.name); })[0];
    return byName ? byName[1] : ICONS[p.type] || '📦';
  }

  // The banner above the shelves changes height; what is being looked at stays where it is.
  function keepStill(change) {
    function top() { var f = box.querySelector('.sh-furniture'); return f ? f.getBoundingClientRect().top : null; }
    var before = top(), after;
    change();
    after = top();
    if (before != null && after != null && before < 60 && before !== after) root.scrollBy(0, after - before);
  }
  function redraw() { keepStill(shelves.render); }

  function enter(placeId) { leave(); on = placeId; }
  function leave() { cancel(); on = null; picked = null; steps = []; said = null; }

  // ---- what is added to a drawn place ----
  function button(what, text, cls, attrs) {
    return '<button type="button" class="' + (cls || '') + '" data-arrange="' + what + '"' + (attrs || '') + '>' + text + '</button>';
  }
  function banner(thing) {
    var text = said ? said.text : thing ? 'Tap a shelf to put ' + named(thing) + ' there, or a place below.' : 'Drag a thing, or tap it and then a shelf.';
    return '<div class="sh-banner' + (said && said.bad ? ' sh-bad' : '') + '"><span class="sh-grow' + (text.length > 48 ? ' sh-long' : '') +
      '" role="status">' + esc(text) + '</span>' + button('undo', '↶ Undo', '', steps.length ? '' : ' disabled') + button('done', 'Done', 'primary') + '</div>';
  }
  function tray(thing) {
    var places = WTC.places().filter(function (p) { return p.id !== on; });
    var html = places.map(function (p) { return button('send', iconOf(p) + ' ' + esc(p.name), '', ' data-to="' + esc(p.id) + '"'); }).join('');
    if (on !== UNSORTED) html += button('send', '📦 Unsorted', '', ' data-to="' + UNSORTED + '"');
    return '<div class="sh-tray"><span>Move ' + (thing ? esc(named(thing)) + ' ' : '') + 'to another place:</span>' + html + '</div>';
  }

  // After every draw of the Shelves screen: the draw replaced the HTML.
  function decorate() {
    var now = shelves.current();
    if (on !== null && (now.view !== 'place' || now.placeId !== on)) leave();
    if (now.view !== 'place') return;
    var head = box.querySelector('.sh-unit-head'), furniture = box.querySelector('.sh-furniture');
    if (!head || !furniture || box.querySelector('[data-arrange]')) return;
    if (on === null) {
      head.querySelector('.sh-head-tools').innerHTML =
        button('start', '<span aria-hidden="true">✥</span><span class="sh-word"> Arrange</span>', 'sh-arrange', ' aria-label="Arrange"');
      return;
    }
    var edit = head.querySelector('[data-act="editPlace"]'), hint = box.querySelector('.sh-hint');
    if (edit) edit.hidden = true;
    if (hint) hint.parentNode.removeChild(hint);
    if (picked !== null && !cellOf(picked)) picked = null;
    var thing = picked === null ? null : WTC.find(picked);
    head.insertAdjacentHTML('afterend', banner(thing));
    furniture.classList.add('sh-arranging');
    if (thing) furniture.classList.add('sh-has-pick');
    all(furniture, '.sh-shelf').forEach(function (section) {
      var add = section.querySelector('.sh-add'), row = section.querySelector('.sh-row');
      if (add) add.parentNode.removeChild(add);
      if (thing) {
        section.querySelector('.sh-shelf-head').insertAdjacentHTML('beforeend', button('put', '⤓ Put here', 'sh-drop',
          ' data-shelf="' + row.getAttribute('data-shelf') + '" aria-label="' + esc('Put ' + thing.name + ' on ' + section.querySelector('.sh-shelf-name').textContent) + '"'));
      }
    });
    all(furniture, '.sh-cell').forEach(function (cell) {
      var id = idOf(cell);
      cell.setAttribute('aria-pressed', String(id === picked));
      if (id === picked) cell.classList.add('sh-picked');
      if (said && said.id === id) cell.classList.add('sh-hit');
      if (drag && drag.ghost && drag.id === id) cell.classList.add('sh-left');
    });
    furniture.insertAdjacentHTML('afterend', tray(thing));
  }

  // ---- moving ----
  // index: how many of the others on that shelf come before it; null = at the end. keep: stay in hand if refused.
  function putThing(id, placeId, shelf, index, keep) {
    var it = WTC.find(id), place = placeRow(placeId), lines, others, from, fromShelf, r, other;
    if (!it || (!place && placeId !== UNSORTED)) { picked = null; said = null; redraw(); return; }
    from = shelves.placeIdOf(it);
    fromShelf = shelfNow(it, from);
    lines = shelves.linesOn(placeId, shelf);
    others = lines.filter(function (o) { return o.id !== id; });
    if (index == null) index = others.length;
    if (from === placeId && fromShelf === shelf && lines.indexOf(it) === index) {      // where it already is
      picked = null; said = null; redraw(); return;
    }
    r = plan(S, it, { place: place, shelf: shelf, lines: others, index: index }, WTC.state.items, WTC.places());
    if (!r.ok) {
      other = WTC.find(r.into);
      picked = keep ? id : null;
      said = { text: refusal(r.why, it, other, whereIs(shelves.describe(other))), bad: true };
      redraw();
      return;
    }
    steps.push({ name: it.name, changes: r.changes });
    if (steps.length > KEPT) steps.shift();
    picked = null;
    said = null;
    keepStill(function () {
      WTC.act.apply(r.changes);
      said = { text: movedText(r, id, from, fromShelf), id: r.into || id };
      shelves.render();
    });
  }
  function movedText(r, id, from, fromShelf) {
    var v = shelves.describe(WTC.find(r.into || id)), text;
    if (r.into) text = 'Combined with the ' + named(v.item) + ' already in ' + whereIs(v) + '.' + (v.amount ? ' Together: ' + v.amount + '.' : '');
    else if (v.placeId !== from) text = 'Moved ' + named(v.item) + ' to ' + whereIs(v) + '.';
    else text = 'Moved ' + named(v.item) + (v.shelf !== fromShelf ? ' to ' : ' along ') + v.shelfName + '.';
    return r.changes[0].set.expires_on === null ? text + ' Its guessed fridge date was dropped.' : text;
  }
  // To another place: the end of its first shelf (not a fridge door).
  function send(id, placeId, keep) {
    var p = placeRow(placeId);
    putThing(id, placeId, p ? shelves.shelfOf({}, p) : 0, null, keep);
  }
  function undo() {
    var step = steps.pop();
    if (!step) return;
    picked = null;
    if (!untouched(step.changes, WTC.find)) {
      said = { text: '“' + step.name + '” was changed since, so that move cannot be undone.', bad: true };
      redraw();
      return;
    }
    said = { text: 'Undone: “' + step.name + '” is back where it was.' };
    keepStill(function () { WTC.act.apply(step.changes.map(function (c) { return { id: c.id, set: c.was }; })); });
  }
  function tapThing(id) {
    var cell = cellOf(id), row;
    if (!cell) return;
    if (picked === null || picked === id) {
      picked = picked === id ? null : id;
      said = null;
      redraw();
      return;
    }
    row = cell.closest('.sh-row');
    putThing(picked, on, +row.getAttribute('data-shelf'), onThing(all(row, '.sh-cell').map(idOf), picked, id), true);
  }

  // ---- where a point is ----
  // On a shelf: onto a thing, between things, or (on the shelf's name) at the end.
  function spotIn(section, el, x, y, moved) {
    var row = section.querySelector('.sh-row'), cells = all(row, '.sh-cell');
    var others = cells.filter(function (c) { return idOf(c) !== moved; }), cell = el.closest('.sh-cell'), index;
    if (cell) index = onThing(cells.map(idOf), moved, idOf(cell));
    else if (el.closest('.sh-shelf-head')) index = others.length;
    else index = indexAt(others.map(function (c) { return c.getBoundingClientRect(); }), x, y);
    return { shelf: +row.getAttribute('data-shelf'), index: index, el: section, cells: others };
  }
  function targetAt(x, y, moved) {
    var el = doc.elementFromPoint(x, y), place, section;
    if (!el || !box.contains(el)) return null;
    place = el.closest('[data-arrange="send"]');
    if (place) return { send: place.getAttribute('data-to'), el: place };
    section = el.closest('.sh-shelf');
    return section ? spotIn(section, el, x, y, moved) : null;
  }

  // ---- dragging ----
  function unmark() {
    all(box, '.sh-over, .sh-before, .sh-after').forEach(function (e) {
      e.classList.remove('sh-over'); e.classList.remove('sh-before'); e.classList.remove('sh-after');
    });
  }
  // Show where it would land: the shelf or place button, and a bar beside the spot.
  function mark(t) {
    unmark();
    if (drag && drag.ghost) drag.ghost.classList.toggle('sh-aim', !!(t && t.send));
    if (!t) return;
    t.el.classList.add('sh-over');
    if (t.index == null || !t.cells || !t.cells.length) return;
    if (t.index < t.cells.length) t.cells[t.index].classList.add('sh-before');
    else t.cells[t.cells.length - 1].classList.add('sh-after');
  }
  function grab(cell, x, y, kind) {
    cancel();
    drag = { id: idOf(cell), kind: kind, x0: x, y0: y, x: x, y: y, ghost: null, armed: false, off: null };
  }
  // The finger has moved: a copy of the thing comes off the shelf and follows it.
  function lift() {
    var cell, ghost, d = drag;
    if (picked !== null) { picked = null; said = null; redraw(); }
    cell = cellOf(d.id);
    if (!cell) return;
    ghost = cell.cloneNode(false);
    ghost.innerHTML = cell.innerHTML.replace(/(id="|url\(#)shc/g, '$1gshc');     // its own clip paths
    ghost.className = 'sh-cell sh-flying';
    ghost.removeAttribute('data-id');
    ghost.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(ghost);
    doc.body.classList.add('sh-dragging');
    cell.classList.add('sh-left');
    d.ghost = ghost;
    root.requestAnimationFrame(function () { edge(d); });
  }
  function moveGhost() {
    drag.ghost.style.left = Math.round(drag.x - drag.ghost.offsetWidth / 2) + 'px';
    drag.ghost.style.top = Math.round(drag.y - 90) + 'px';
    mark(targetAt(drag.x, drag.y, drag.id));
  }
  function follow(x, y) {
    if (!drag) return;
    drag.x = x;
    drag.y = y;
    if (!drag.ghost) {
      if (Math.abs(x - drag.x0) < SLOP && Math.abs(y - drag.y0) < SLOP) return;
      lift();
      if (!drag || !drag.ghost) return;
    }
    moveGhost();
  }
  function pace(depth) { return Math.min(18, 4 + Math.round(depth / 6)); }
  // Held near the top or bottom edge, the page scrolls, so a shelf that is off the screen can be reached.
  function edge(d) {
    if (drag !== d) return;
    var note = box.querySelector('.sh-banner'), h = root.innerHeight, y = d.y, by = 0, was = root.pageYOffset;
    var top = Math.min(h * 0.25, Math.max(100, note ? note.getBoundingClientRect().bottom + 16 : 0)), bottom = h - 90;
    if (y >= top && y <= bottom) d.armed = true;      // picked up inside an edge: only a push further scrolls
    if (y < top && (d.armed || y < d.y0 - SLOP)) by = -pace(top - y);
    else if (y > bottom && (d.armed || y > d.y0 + SLOP)) by = pace(y - bottom);
    if (by) {
      root.scrollBy(0, by);
      if (root.pageYOffset !== was) mark(targetAt(d.x, d.y, d.id));
    }
    root.requestAnimationFrame(function () { edge(d); });
  }
  function cancel() {
    var d = drag, cell;
    if (!d) return;
    drag = null;
    if (d.off) d.off();
    if (!d.ghost) return;
    d.ghost.parentNode.removeChild(d.ghost);
    doc.body.classList.remove('sh-dragging');
    unmark();
    cell = cellOf(d.id);
    if (cell) cell.classList.remove('sh-left');
  }
  // Letting go. false: it was never lifted, so it was a tap.
  function release(x, y) {
    var d = drag, t;
    if (!d.ghost) { cancel(); return false; }
    t = targetAt(x, y, d.id);
    cancel();
    eatClick = true;       // a mouse sends a click after this: it is not a tap
    root.setTimeout(function () { eatClick = false; }, 0);
    if (t && t.send) send(d.id, t.send, false);
    else if (t && t.index != null) putThing(d.id, on, t.shelf, t.index, false);
    return true;
  }

  // ---- fingers ----
  // The listeners sit on the thing touched: a redraw may take it off the page, and its events still come to it.
  box.addEventListener('touchstart', function (e) {
    if (on === null) return;
    if (e.touches.length > 1) { cancel(); return; }
    var node = e.target, cell = (node.nodeType === 3 ? node.parentNode : node).closest('.sh-cell');
    if (!cell) return;
    var first = e.changedTouches[0], key = first.identifier, gliding = Date.now() - scrolledAt < 100;
    grab(cell, first.clientX, first.clientY, 'touch');
    var d = drag;
    function mine(ev) {
      var i;
      for (i = 0; i < ev.changedTouches.length; i++) if (ev.changedTouches[i].identifier === key) return ev.changedTouches[i];
      return null;
    }
    function move(ev) {
      var t = mine(ev);
      if (!t || drag !== d) return;
      if (ev.cancelable) ev.preventDefault();
      follow(t.clientX, t.clientY);
    }
    function end(ev) {
      var t = mine(ev);
      if (!t || drag !== d) return;
      if (ev.cancelable) ev.preventDefault();     // no click after it: the tap is handled here
      // A touch that only stops a gliding page is not a tap.
      if (release(t.clientX, t.clientY) || gliding) return;
      if (!ev.cancelable) tapped = { id: d.id, at: Date.now() };     // a click may still follow: not a second tap
      tapThing(d.id);
    }
    function lost() { if (drag === d) cancel(); }
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', lost);
    d.off = function () {
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', lost);
    };
  }, { passive: true });
  // Old Safari only lets a later listener stop scrolling if one like this was there from the start.
  root.addEventListener('touchmove', function (e) {
    if (drag && drag.kind === 'touch' && e.cancelable) e.preventDefault();
  }, { passive: false });
  root.addEventListener('touchstart', function () { touchAt = Date.now(); }, { passive: true });
  root.addEventListener('touchend', function () { touchAt = Date.now(); }, { passive: true });
  root.addEventListener('scroll', function () { scrolledAt = Date.now(); }, { passive: true });

  // ---- a mouse ----
  // A finger also sends pointer (or, later, mouse) events; those are left to the touch listeners above.
  function isMouse(e) { return POINTER ? e.pointerType === 'mouse' : Date.now() - touchAt > 800; }
  box.addEventListener(POINTER ? 'pointerdown' : 'mousedown', function (e) {
    var cell = on !== null && e.button === 0 && isMouse(e) && e.target.closest('.sh-cell');
    if (!cell) return;
    e.preventDefault();       // no text selection while dragging
    grab(cell, e.clientX, e.clientY, 'mouse');
  });
  root.addEventListener(POINTER ? 'pointermove' : 'mousemove', function (e) {
    if (!drag || drag.kind !== 'mouse' || !isMouse(e)) return;
    if (e.buttons === 0) { cancel(); return; }       // let go outside the window
    follow(e.clientX, e.clientY);
  });
  root.addEventListener(POINTER ? 'pointerup' : 'mouseup', function (e) {
    if (drag && drag.kind === 'mouse' && isMouse(e)) release(e.clientX, e.clientY);    // a tap: the click that follows
  });
  root.addEventListener('blur', cancel);
  box.addEventListener('contextmenu', function (e) { if (on !== null && e.target.closest('.sh-cell')) e.preventDefault(); });
  doc.addEventListener('click', function (e) { if (eatClick) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ---- taps and buttons ----
  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-arrange]'), section, t;
    if (b) {
      var what = b.getAttribute('data-arrange');
      if (what === 'start') { enter(shelves.current().placeId); redraw(); }
      else if (what === 'done') { leave(); redraw(); }
      else if (what === 'undo') undo();
      else if (what === 'put' && picked !== null) putThing(picked, on, +b.getAttribute('data-shelf'), null, true);
      else if (what === 'send' && picked !== null) send(picked, b.getAttribute('data-to'), true);
      else if (what === 'send') { said = { text: 'Tap a thing first, then the place. Or drag it there.' }; redraw(); }
      return;
    }
    if (on === null || picked === null || e.target.closest('button, a')) return;     // a thing: the tap hook has it
    section = e.target.closest('.sh-shelf');
    if (!section) return;
    t = spotIn(section, e.target, e.clientX, e.clientY, picked);
    putThing(picked, on, t.shelf, t.index, true);
  });
  doc.addEventListener('keydown', function (e) {
    if (on === null || (e.key !== 'Escape' && e.key !== 'Esc')) return;
    if (drag) cancel();
    else if (picked !== null) { picked = null; said = null; redraw(); }
  });

  // ---- hooks into the screens ----
  shelves.hooks.tap = function (id) {
    if (on === null) return false;
    if (tapped.id !== id || Date.now() - tapped.at > 700) tapThing(id);     // else a finger's tap, handled already
    return true;
  };
  // The panel's Move button: that thing's place, in Arrange mode, with it in hand.
  shelves.hooks.move = function (id) {
    var it = WTC.find(id), placeId, cell, r;
    if (!it) return;
    placeId = shelves.placeIdOf(it);
    enter(placeId);
    if (shelves.linesOn(placeId, shelfNow(it, placeId)).indexOf(it) !== -1) picked = id;
    else said = { text: named(it) + ' is not on a shelf now, so there is nothing to move.' };
    shelves.openPlace(placeId);
    cell = picked === null ? null : cellOf(picked);
    if (cell) { r = cell.getBoundingClientRect(); root.scrollBy(0, r.top - (root.innerHeight - r.height) / 2); }
  };
  WTC.on('shelves', decorate);
  ['list', 'capture', 'restock', 'recipes', 'prep', 'week'].forEach(function (tab) { WTC.on('tab:' + tab, leave); });
})(typeof window !== 'undefined' ? window : globalThis);
