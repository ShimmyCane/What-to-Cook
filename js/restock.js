/* What to Make — Restock: what is running out, the shopping list, and what was used or tossed.
 * The suggestions and the report are worked out by stock.js; only the shopping list is saved. */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, U = root.WTCUtil, $ = WTC.$, el = U.el, button = U.button;
  var REPORT_DAYS = 30;
  var state = WTC.state, list = state.shopping;

  function live() { return list.filter(function (r) { return !r.removed; }); }
  function amount(r) { return [r.quantity == null ? '' : S.round1(r.quantity), r.unit].filter(function (x) { return x !== '' && x != null; }).join(' '); }
  function changed() { WTC.persist(); render(); }

  // ---- the list ----
  WTC.addToShopping = function (rows) {
    rows.forEach(function (r) {
      if (live().some(function (x) { return S.norm(x.name) === S.norm(r.name); })) return;   // once is enough
      var row = { id: U.newUuid(), name: r.name.trim(), quantity: r.quantity == null ? null : r.quantity, unit: r.unit || '',
        source: 'manual', ticked: false, created_at: WTC.nowIso() };
      WTC.touch(row);
      list.push(row);
    });
    changed();
  };
  // Marked first and deleted when the database agrees; without a sign-in it simply stays hidden.
  WTC.removeShopping = function (ids) {
    list.forEach(function (r) { if (ids.indexOf(r.id) !== -1) { r.removed = true; WTC.touch(r); } });
  };

  // ---- drawing ----
  function fill(id, rows, emptyText, draw) {
    var ul = $(id);
    ul.textContent = '';
    rows.forEach(function (r) { ul.appendChild(draw(r)); });
    if (!rows.length) ul.appendChild(el('li', 'hint', emptyText));
  }
  function line(name, sub) {
    var li = el('li', 'slot'), txt = el('div', 'grow');
    txt.appendChild(el('div', 'sname', name));
    if (sub) txt.appendChild(el('div', 'meta', sub));
    li.appendChild(txt);
    return li;
  }
  function suggestions() {
    return S.restock(state.items, state.checks).filter(function (s) {
      return !live().some(function (r) { return S.norm(r.name) === S.norm(s.name); });
    });
  }
  function render() {
    if (!WTC.isShown('restock')) return;
    var low = suggestions(), rows = live();
    $('lowAddAll').hidden = low.length < 2;
    fill('lowList', low, 'Nothing is running out, as far as the record shows.', function (s) {
      var li = line(s.name, s.why + (s.quantity != null ? ' · suggest ' + amount(s) : ''));
      var add = button('tiny', '+ List', function () { WTC.addToShopping([s]); });
      add.setAttribute('aria-label', 'Add ' + s.name + ' to the list');
      li.appendChild(add);
      return li;
    });

    fill('shopList', rows, 'The list is empty.', function (r) {
      var li = el('li', 'slot'), lab = el('label', 'check grow'), box = el('input');
      box.type = 'checkbox'; box.checked = r.ticked;
      box.addEventListener('change', function () { r.ticked = box.checked; WTC.touch(r); changed(); });
      lab.appendChild(box);
      lab.appendChild(el('span', 'sname' + (r.ticked ? ' got' : ''), r.name));
      lab.appendChild(el('span', 'meta', amount(r)));
      li.appendChild(lab);
      var x = button('tiny', '✕', function () { WTC.removeShopping([r.id]); changed(); });
      x.setAttribute('aria-label', 'Remove ' + r.name);
      li.appendChild(x);
      return li;
    });
    var got = rows.filter(function (r) { return r.ticked; }).length;
    $('putAway').disabled = !got;
    $('putAway').textContent = '📦 Put away what I bought' + (got ? ' (' + got + ')' : '');

    fill('usageList', S.usageReport(state.items, state.checks, null, REPORT_DAYS), 'Nothing logged yet. Tap a thing on 🏠 Shelves or ☰ List, then Used some, or lower how many there are.', function (u) {
      var unit = u.unit ? ' ' + u.unit : '', bits = [];
      if (u.used) bits.push('used ' + u.used + unit + ' (about ' + u.perWeek + ' a week)');
      if (u.tossedLines) bits.push('🗑️ tossed ' + (u.tossed ? u.tossed + unit : u.tossedLines + '×'));
      return line(u.name, bits.join(' · '));
    });
  }

  // ---- wiring ----
  $('shopAdd').addEventListener('submit', function (e) {
    e.preventDefault();
    var d = root.WTCParse.parseLine($('shopName').value);   // "2 bags of rice" becomes rice, 2, bags
    if (!d) return;
    $('shopName').value = '';
    WTC.addToShopping([d]);
  });
  $('lowAddAll').addEventListener('click', function () { WTC.addToShopping(suggestions()); });
  $('putAway').addEventListener('click', function () { WTC.putAway(live().filter(function (r) { return r.ticked; })); });
  WTC.on('tab:restock', render);
  WTC.on('pantry', render);
})(window);
