/* What to Make — Add: paste or speak a list, or put shopping away; check the draft; save it.
 * Every route ends in the same draft, and nothing is saved without its tick. Each row lands in a place and a
 * shelf, and a thing had before comes back as it was (WTCParse.previousLine and carryOver). */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, U = root.WTCUtil, P = root.WTCParse, SH = WTC.shelves, $ = WTC.$;
  var items = WTC.state.items, foods = WTC.state.foods;
  var UNITS = ['', 'g', 'kg', 'ml', 'l', 'cup', 'tin', 'bag', 'box', 'pack', 'bottle', 'loaf', 'bunch', 'clove', 'slice', 'pot', 'tub', 'each'];
  var KINDS = [['dry', 'dry food'], ['wet', 'wet food'], ['supply', 'supply'], ['tool', 'tool, kept'], ['space', 'space']];
  var draft = [], fromTranscript = false;

  // ---- fridge life: the food list says how many days a food keeps. Exact name first, then a close match. ----
  function findFood(name) {
    var n = S.norm(name);
    if (!n) return null;
    var known = foods.filter(function (f) { return f.fridge_days != null && f.fridge_days !== '' && !isNaN(Number(f.fridge_days)); });
    var exact = known.filter(function (f) { return S.norm(f.name) === n; });
    var pool = exact.length ? exact : known.filter(function (f) {
      var fn = S.norm(f.name);
      return fn.length > 2 && (n.indexOf(fn) !== -1 || fn.indexOf(n) !== -1);
    });
    return pool.filter(function (f) { return f.location === 'fridge'; })[0] || pool[0] || null;
  }
  // The day it went in and, for the fridge, an expiry from the food list, marked as a guess.
  function fridgeStamp(d, day) {
    var food = findFood(d.name), days = food ? Number(food.fridge_days) : null;
    var guess = !d.expires_on && days !== null && d.stored_location === 'fridge';
    return { days: days, expires_on: guess ? S.addDays(day, days) : d.expires_on || null,
      note: guess ? 'Expiry from the food list: keeps about ' + days + ' days in the fridge (?).' : '' };
  }

  // ---- places and shelves ----
  function placeById(id) { return WTC.places().filter(function (p) { return p.id === id; })[0] || null; }
  function shelvesOf(p) { return p && Array.isArray(p.shelves) && p.shelves.length ? p.shelves : ['Shelf']; }
  function foodType(p) { return !!p && (p.type === 'fridge' || p.type === 'freezer' || p.type === 'pantry'); }
  function placeOfLine(it) { var id = SH.placeIdOf(it); return id === 'unsorted' ? null : id; }

  // Where a row goes and what it is, for everything nobody has picked by hand. A place picked in the row or
  // above the list wins; then "frozen" in the words; then where it was last time; then a guess from the name.
  function settle(d) {
    var prev = P.previousLine(d.name, items), kind = d.kindPicked ? d.kind : prev ? prev.kind : d.guess.kind;
    var was = prev ? placeById(placeOfLine(prev)) : null;
    if (!d.placePicked) {
      var frozen = d.guess.location === 'freezer' && !(was && was.type === 'freezer');
      d.storage_id = prev && !frozen ? placeOfLine(prev) : P.guessStorage(d.name, kind, d.guess.location, WTC.places());
    }
    var place = placeById(d.storage_id);
    if (!place) d.storage_id = null;
    if (!d.shelfPicked) d.shelf = !place ? 0 : prev && was && was.id === place.id ? SH.shelfOf(prev, place) : SH.shelfOf({}, place);
    if (!d.unitPicked) d.unit = d.guess.unit || (prev && prev.unit) || '';
    d.stored_location = foodType(place) ? place.type : !place && prev && prev.stored_location === 'kitchen' ? 'kitchen' : 'other';
    // A word nobody knows, put in a cupboard or a shed by hand, is not something to cook with.
    var unknown = !prev && !P.classify(d.name) && d.guess.kind !== 'space' && d.placePicked && place && !foodType(place);
    var hit = findLine(d);
    if (!d.kindPicked) d.kind = hit ? hit.kind : prev ? prev.kind : unknown ? 'supply' : d.guess.kind;
  }

  // Same name, place and expiry is the same line. A date the food list would add counts too.
  function findLine(d) {
    function at(expires) {
      return items.find(function (it) {
        return it.status === 'in_stock' && S.norm(it.name) === S.norm(d.name) &&
          (it.expires_on || null) === (expires || null) && SH.placeIdOf(it) === (d.storage_id || 'unsorted');
      });
    }
    var dated = fridgeStamp(d, WTC.todayIso()).expires_on;
    // Bought again: an older line without a date is not the same food as the fresh one.
    return d.bought && dated !== (d.expires_on || null) ? at(dated) : at(d.expires_on) || at(dated);
  }

  // ---- the draft ----
  // base: a parsed row. What the words said is kept in guess, so that the rest can be worked out again.
  function draftRow(base) {
    var d = Object.assign({ keep: true, expires_on: null, quality: 'unknown', notes: '', raw: '', category: '' }, base);
    d.guess = { kind: d.kind, unit: d.unit || '', location: d.stored_location };
    var place = $('placePick').value, shelf = $('shelfPick').value;   // picked by hand above the list: beats the guess
    if (place) {
      d.placePicked = true;
      d.storage_id = place === 'unsorted' ? null : place;
      if (place !== 'unsorted' && shelf !== '') { d.shelfPicked = true; d.shelf = +shelf; }
    }
    settle(d);
    return d;
  }
  function openDraft(rows, isTranscript) {
    draft = rows; fromTranscript = isTranscript;
    renderDraft();
    $('review').hidden = !draft.length;
    $('saveNote').hidden = true;
  }
  function describe(d) {
    var hit = findLine(d), food = findFood(d.name), place = placeById(d.storage_id);
    var where = place ? place.name + ' › ' + shelvesOf(place)[hit && !d.shelfPicked ? SH.shelfOf(hit, place) : d.shelf] : 'Unsorted';
    var fate = !hit ? 'new line in ' + where
      : d.bought && S.holding(hit) != null && (!d.unit || S.sameUnit(hit.unit, d.unit)) ? 'adds to the ' + S.round1(S.holding(hit)) + ' already in ' + where
      : 'already in ' + where + ', will update that line';
    return (d.raw ? 'from: "' + d.raw + '" · ' : '') + fate + (food ? ' · keeps about ' + Number(food.fridge_days) + ' days in the fridge' : '');
  }
  function options(list) { return list.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join(''); }
  function select(sel, list, value) {
    sel.textContent = '';
    list.forEach(function (o) { var op = U.el('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.value = value;
  }
  function placeList() { return WTC.places().map(function (p) { return [p.id, p.name]; }); }
  function shelfList(place) { return shelvesOf(place).map(function (name, i) { return [String(i), name]; }); }
  var ROW =
    '<div class="draft-row">' +
      '<label class="check"><input type="checkbox" data-f="keep"> keep</label>' +
      '<input type="text" data-f="name" aria-label="Name">' +
      '<input type="number" step="any" min="0" inputmode="decimal" data-f="quantity" aria-label="Quantity">' +
      '<select data-f="unit" aria-label="Unit">' + options(UNITS.map(function (u) { return [u, u || '(no unit)']; })) + '</select>' +
      '<select data-f="kind" aria-label="Kind">' + options(KINDS) + '</select>' +
      '<select data-f="storage_id" aria-label="Place"></select>' +
      '<select data-f="shelf" aria-label="Shelf"></select>' +
      '<input type="date" data-f="expires_on" aria-label="Expiry date">' +
    '</div><div class="meta"></div>';

  // The choices worked out from the others, and the line that says what saving will do.
  function showRow(li, d) {
    var unit = li.querySelector('[data-f="unit"]'), place = placeById(d.storage_id), hit = findLine(d);
    if (d.unit && !Array.prototype.some.call(unit.options, function (o) { return o.value === d.unit; })) {
      var op = U.el('option', '', d.unit); op.value = d.unit; unit.appendChild(op);
    }
    unit.value = d.unit || '';
    li.querySelector('[data-f="kind"]').value = d.kind;
    select(li.querySelector('[data-f="storage_id"]'), placeList().concat([['', 'Unsorted']]), d.storage_id || '');
    var shelf = li.querySelector('[data-f="shelf"]');
    select(shelf, shelfList(place), String(hit && place && !d.shelfPicked ? SH.shelfOf(hit, place) : d.shelf));
    shelf.disabled = !place;
    li.querySelector('.meta').textContent = describe(d);
  }
  function renderDraft() {
    var list = $('draft');
    list.textContent = '';
    draft.forEach(function (d) {
      var li = U.el('li', 'card');
      li.innerHTML = ROW;
      li.querySelector('[data-f="keep"]').checked = d.keep;
      ['name', 'quantity', 'expires_on'].forEach(function (f) { li.querySelector('[data-f="' + f + '"]').value = d[f] == null ? '' : String(d[f]); });
      showRow(li, d);
      li.querySelectorAll('[data-f]').forEach(function (input) {
        var f = input.dataset.f;
        function changed() {
          var v = input.value;
          if (f === 'keep') { d.keep = input.checked; return; }
          if (f === 'quantity') d.quantity = v === '' ? null : +v;
          else if (f === 'expires_on') d.expires_on = v || null;
          else if (f === 'storage_id') {
            if ((d.storage_id || '') === v) return;
            d.storage_id = v || null; d.placePicked = true; d.shelfPicked = false;
          } else if (f === 'shelf') {
            if (String(d.shelf) === v && d.shelfPicked) return;
            d.shelf = +v; d.shelfPicked = true; d.placePicked = true;
          } else {
            d[f] = v;
            if (f === 'kind') d.kindPicked = true;
            if (f === 'unit') d.unitPicked = true;
          }
          settle(d);
          showRow(li, d);
        }
        input.addEventListener('input', changed);
        // Older Safari does not send "input" for a list of choices.
        if (input.tagName === 'SELECT') input.addEventListener('change', changed);
      });
      list.appendChild(li);
    });
  }
  // ---- saving ----
  function updateLine(it, d) {
    var was = it.quantity, wasUnit = it.unit || '';
    var unit = d.unit && !S.sameUnit(d.unit, wasUnit) ? d.unit : wasUnit;    // "bags" and "bag" are one unit
    if (d.bought) {
      var held = S.holding(it), gone = was == null ? 0 : was - held;
      if (gone > 0) WTC.log(it, 'ate', gone, 'before restocking');
      if (d.quantity != null) {
        if (unit !== wasUnit && was != null) WTC.log(it, 'kept', null, 'restocked in another unit, was ' + (was + ' ' + wasUnit).trim());
        it.quantity = S.round2((unit === wasUnit && held || 0) + d.quantity);
        it.unit = unit;
      } else if (gone > 0) it.quantity = S.round2(held);
      it.counted_on = WTC.todayIso();
      it.notes = (it.notes || '').replace(/running low(\s*\(from:[^)]*\))?/i, '').trim();
    } else {
      WTC.recount(it, d.quantity != null ? d.quantity : it.quantity, unit);
      it.raw_text = d.raw;
      it.source = d.source;
    }
    // What it is stays as recorded unless picked here: a supply is never turned into food by a guess.
    if (d.kindPicked) it.kind = d.kind;
    it.category = it.category || d.category || '';
    var place = placeById(d.storage_id);
    if (d.shelfPicked && place && SH.shelfOf(it, place) !== d.shelf) {     // moving is not using
      var position = SH.nextPosition(place.id, d.shelf);
      it.storage_id = place.id; it.shelf = d.shelf; it.position = position;
    }
    WTC.touch(it);
  }
  function addLine(d) {
    var stamp = fridgeStamp(d, WTC.todayIso()), prev = P.previousLine(d.name, items), place = placeById(d.storage_id);
    var carried = P.carryOver(prev, d.unit);
    var same = prev && place && SH.placeIdOf(prev) === place.id && SH.shelfOf(prev, place) === d.shelf;
    WTC.act.add(Object.assign({}, carried, { name: d.name.trim(), kind: d.kind, category: carried.category || d.category || '',
      quality: d.quality, quantity: d.quantity, unit: carried.unit, expires_on: stamp.expires_on, stored_location: d.stored_location,
      storage_id: place ? place.id : null, shelf: d.shelf,
      position: same ? +prev.position || 0 : SH.nextPosition(place ? place.id : 'unsorted', d.shelf),
      notes: [d.notes, stamp.note].filter(Boolean).join(' '), source: d.source, raw_text: d.raw, fridge_days: stamp.days }));
  }
  $('save').addEventListener('click', function () {
    var keep = draft.filter(function (d) { return d.keep && d.name.trim(); }), added = 0, updated = 0;
    if (!keep.length) { WTC.reportError('Nothing ticked to save.'); return; }
    keep.forEach(function (d) {
      var it = findLine(d);
      if (it) { updateLine(it, d); updated++; } else { addLine(d); added++; }
    });
    if (fromTranscript) {   // archived in full, whatever was saved
      WTC.state.transcripts.push({ id: U.newUuid(), text: $('transcript').value, method: $('source').value,
        parsed_count: keep.length, added: added, updated: updated, at: WTC.nowIso(), synced: false });
      $('transcript').value = '';
      WTC.emit('archive');
    }
    WTC.removeShopping(keep.map(function (d) { return d.shopId; }).filter(Boolean));
    WTC.persist();
    openDraft([], false);
    $('saveNote').hidden = false;
    $('saveNote').textContent = 'Saved: ' + added + ' new, ' + updated + ' updated.';
    WTC.showTab('pantry');
    WTC.emit('pantry');
  });

  // ---- which place and shelf, above the list ----
  function showShelfPick() {
    var place = placeById($('placePick').value), was = $('shelfPick').value;
    $('shelfRow').hidden = !place;
    select($('shelfPick'), [['', 'Sort it for me (guess)']].concat(place ? shelfList(place) : []), was);
    if ($('shelfPick').selectedIndex < 0) $('shelfPick').value = '';
  }
  function fillPlacePick() {
    var was = $('placePick').value;
    select($('placePick'), [['', 'Sort it for me (guess)']].concat(placeList(), [['unsorted', 'Unsorted']]), was);
    if ($('placePick').selectedIndex < 0) $('placePick').value = '';
    showShelfPick();
  }
  $('placePick').addEventListener('change', function () { $('shelfPick').value = ''; showShelfPick(); });
  WTC.on('tab:capture', fillPlacePick);
  WTC.on('pantry', function () { if (WTC.isShown('capture')) fillPlacePick(); });
  fillPlacePick();

  // ---- route 1: a typed, spoken or pasted list ----
  $('parse').addEventListener('click', function () {
    var source = $('source').value;
    var rows = P.parseTranscript($('transcript').value).map(function (d) { return draftRow(Object.assign({ source: source }, d)); });
    if (!rows.length) WTC.reportError('Nothing to sort. Paste or type something first.');
    openDraft(rows, true);
  });

  // ---- route 2: bought things from the shopping list, set up like the last time each was here ----
  WTC.putAway = function (rows) {
    fillPlacePick();
    openDraft(rows.map(function (r) {
      var said = P.parseLine(r.name) || { kind: 'dry', stored_location: 'pantry', category: '' };
      return draftRow({ bought: true, shopId: r.id, name: r.name, quantity: r.quantity, unit: r.unit || '', kind: said.kind,
        category: said.category, stored_location: said.stored_location, quality: 'new', source: 'manual' });
    }), false);
    WTC.showTab('capture');
    $('review').scrollIntoView({ block: 'start' });
  };

  // ---- speech, where the browser supports it. Typing always works. ----
  $('listen').addEventListener('click', function () {
    var Rec = root.SpeechRecognition || root.webkitSpeechRecognition, note = $('listenNote');
    note.hidden = false;
    if (!Rec) { note.textContent = 'Speech is not available in this browser. Type, or use the keyboard microphone.'; return; }
    try {
      var rec = new Rec();
      rec.lang = 'en-GB'; rec.interimResults = false; rec.maxAlternatives = 1;
      note.textContent = 'Listening… say the list, then pause.';
      rec.onresult = function (ev) {
        var box = $('transcript');
        box.value = (box.value ? box.value + '\n' : '') + ev.results[0][0].transcript;
        note.textContent = 'Heard it. Check the words, then sort.';
      };
      rec.onerror = function (ev) {
        note.textContent = 'Speech stopped: ' + ev.error + '. Type instead.';
        WTC.reportError('Speech: ' + ev.error);
      };
      rec.start();
    } catch (e) { WTC.reportError('Speech could not start: ' + e.message); }
  });
})(window);
