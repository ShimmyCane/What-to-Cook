/* What to Cook — Add: paste or speak a list, or put shopping away; check the draft; save it.
 * Every route ends in the same draft, and nothing is saved without its tick. */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, U = root.WTCUtil, $ = WTC.$;
  var items = WTC.state.items, foods = WTC.state.foods;
  var UNITS = ['', 'g', 'kg', 'ml', 'l', 'cup', 'tin', 'bag', 'box', 'pack', 'bottle', 'loaf', 'bunch', 'clove', 'slice', 'pot', 'tub', 'each'];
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

  // Same name, place and expiry is the same line. A date the food list would add counts too.
  function findLine(d) {
    function at(expires) {
      return items.find(function (it) {
        return it.status === 'in_stock' && S.norm(it.name) === S.norm(d.name) &&
          (it.expires_on || null) === (expires || null) && it.stored_location === d.stored_location;
      });
    }
    var dated = fridgeStamp(d, WTC.todayIso()).expires_on;
    // Bought again: an older line without a date is not the same food as the fresh one.
    return d.bought && dated !== (d.expires_on || null) ? at(dated) : at(d.expires_on) || at(dated);
  }

  // ---- the draft ----
  function openDraft(rows, isTranscript) {
    draft = rows; fromTranscript = isTranscript;
    renderDraft();
    $('review').hidden = !draft.length;
    $('saveNote').hidden = true;
  }
  function describe(d) {
    var hit = findLine(d), food = findFood(d.name);
    var fate = !hit ? 'new line'
      : d.bought && S.norm(hit.unit) === S.norm(d.unit) && S.holding(hit) != null ? 'adds to the ' + S.round1(S.holding(hit)) + ' already there'
      : 'already in the pantry, will update that line';
    return (d.raw ? 'from: "' + d.raw + '" · ' : '') + fate + (food ? ' · keeps about ' + Number(food.fridge_days) + ' days in the fridge' : '');
  }
  function options(list) { return list.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join(''); }
  var ROW =
    '<div class="draft-row">' +
      '<label class="check"><input type="checkbox" data-f="keep"> keep</label>' +
      '<input type="text" data-f="name" aria-label="Name">' +
      '<input type="number" step="any" min="0" inputmode="decimal" data-f="quantity" aria-label="Quantity">' +
      '<select data-f="unit" aria-label="Unit">' + options(UNITS.map(function (u) { return [u, u || '(no unit)']; })) + '</select>' +
      '<select data-f="kind" aria-label="Kind">' + options([['dry', 'dry'], ['wet', 'wet'], ['tool', 'tool'], ['space', 'space']]) + '</select>' +
      '<select data-f="stored_location" aria-label="Place">' + options(S.PLACES.map(function (p) { return [p.id, p.label.toLowerCase()]; })) + '</select>' +
      '<input type="date" data-f="expires_on" aria-label="Expiry date">' +
    '</div><div class="meta"></div>';

  function renderDraft() {
    var list = $('draft');
    list.textContent = '';
    draft.forEach(function (d) {
      var li = U.el('li', 'card');
      li.innerHTML = ROW;
      var unit = li.querySelector('[data-f="unit"]');
      if (UNITS.indexOf(d.unit || '') === -1) { var o = U.el('option', '', d.unit); o.value = d.unit; unit.appendChild(o); }
      li.querySelectorAll('[data-f]').forEach(function (input) {
        var f = input.dataset.f;
        if (f === 'keep') input.checked = d.keep; else input.value = d[f] == null ? '' : String(d[f]);
        input.addEventListener('input', function () {
          var v = input.value;
          d[f] = f === 'keep' ? input.checked : f === 'quantity' ? (v === '' ? null : +v) : f === 'expires_on' ? v || null : v;
          li.querySelector('.meta').textContent = describe(d);
        });
      });
      li.querySelector('.meta').textContent = describe(d);
      list.appendChild(li);
    });
  }

  // ---- saving ----
  function updateLine(it, d) {
    if (d.bought) {
      var held = S.holding(it), gone = it.quantity == null ? 0 : it.quantity - held, same = S.norm(it.unit) === S.norm(d.unit);
      if (gone > 0) WTC.log(it, 'ate', gone, 'before restocking');
      if (d.quantity != null) { it.quantity = S.round2((same && held || 0) + d.quantity); it.unit = d.unit || ''; }
      it.counted_on = WTC.todayIso();
      it.notes = (it.notes || '').replace(/running low(\s*\(from:[^)]*\))?/i, '').trim();
    } else {
      WTC.recount(it, d.quantity != null ? d.quantity : it.quantity, d.unit || it.unit);
      it.raw_text = d.raw;
      it.source = d.source;
    }
    it.kind = d.kind;
    it.category = d.category || it.category;
    WTC.touch(it);
  }
  function newLine(d) {
    var now = WTC.nowIso(), day = WTC.todayIso(), stamp = fridgeStamp(d, day);
    return { id: U.newUuid(), name: d.name.trim(), kind: d.kind, category: d.category || '', subcategory: '',
      quality: d.quality || 'unknown', quantity: d.quantity, unit: d.unit || '', servings_left: null,
      expires_on: stamp.expires_on, freshness: 'unknown', stored_location: d.stored_location,
      purchase_cost: null, notes: [d.notes, stamp.note].filter(Boolean).join(' '), status: 'in_stock', source: d.source,
      raw_text: d.raw || '', purchased_on: day, counted_on: day, daily_rate: d.daily_rate || null, fav: !!d.fav, reviewed_on: null,
      stamped_on: day, fridge_days: stamp.days, tracking: d.tracking || 'priority', created_at: now, updated_at: now, dirty: true, synced: false };
  }
  $('save').addEventListener('click', function () {
    var keep = draft.filter(function (d) { return d.keep && d.name.trim(); }), added = 0, updated = 0;
    if (!keep.length) { WTC.reportError('Nothing ticked to save.'); return; }
    keep.forEach(function (d) {
      var it = findLine(d);
      if (it) { updateLine(it, d); updated++; } else { items.push(newLine(d)); added++; }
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

  // ---- route 1: a typed, spoken or pasted list ----
  $('parse').addEventListener('click', function () {
    var source = $('source').value, place = $('placePick').value;   // a place picked by hand beats the guess
    var rows = root.WTCParse.parseTranscript($('transcript').value).map(function (d) {
      return Object.assign({ keep: true, expires_on: null, source: source }, d, place ? { stored_location: place } : {});
    });
    if (!rows.length) WTC.reportError('Nothing to sort. Paste or type something first.');
    openDraft(rows, true);
  });

  // ---- route 2: bought things from the shopping list, set up like the last time each was in stock ----
  WTC.putAway = function (rows) {
    openDraft(rows.map(function (r) {
      var last = items.filter(function (it) { return S.norm(it.name) === S.norm(r.name); })
        .sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); })[0];
      var base = last ? { kind: last.kind, category: last.category, stored_location: S.placeOf(last), tracking: last.tracking, fav: last.fav, daily_rate: last.daily_rate }
        : root.WTCParse.parseLine(r.name) || { kind: 'dry', stored_location: 'pantry' };
      return Object.assign({}, base, { keep: true, bought: true, shopId: r.id, name: r.name, quantity: r.quantity, unit: r.unit || '',
        quality: 'new', expires_on: null, source: 'manual', raw: '', notes: '' });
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
