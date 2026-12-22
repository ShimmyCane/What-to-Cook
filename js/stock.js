/* What to Cook — stock maths: decay (shelf life), usage (how fast a food goes) and restocking.
 * Pure: no page, no storage, no network, so the tests run in Node (tests/stock.test.js).
 *
 * The record is two lists:
 *   items  — one row per stock line (wtc_items): what we have, how much, when it was counted.
 *   checks — the ledger (wtc_checkins): what happened to it. quantity_used is the amount that went.
 * Everything here is worked out from those two; nothing worked out is ever saved. */
(function (root) {
  'use strict';
  var DAY = 86400000;
  var RULES = {
    soonDays: 3,       // "use soon" starts this many days before the date
    windowDays: 60,    // usage is learned from this many days back
    minSpanDays: 7,    // never spread usage over less than a week, so one busy day is not a habit
    leadDays: 7,       // suggest restocking when this many days or fewer are left
    coverDays: 14      // suggest buying enough for this many days
  };
  var PLACES = [
    { id: 'fridge', icon: '🧊', label: 'Fridge' }, { id: 'freezer', icon: '❄️', label: 'Freezer' },
    { id: 'pantry', icon: '🥫', label: 'Pantry' }, { id: 'kitchen', icon: '🍳', label: 'Kitchen (tools, space)' },
    { id: 'other', icon: '📦', label: 'Unsorted' }
  ];

  // ---- dates and numbers ----
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayOf(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function today() { return dayOf(new Date()); }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) {
    if (!s) return null;
    if (String(s).length > 10) return dayOf(new Date(s));       // a timestamp: its day here, not in UTC
    var p = String(s).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); }
  function addDays(iso, n) { var d = parseDay(iso); d.setDate(d.getDate() + Math.round(n)); return isoDay(d); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function round2(n) { return Math.round(n * 100) / 100; }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  // ---- items ----
  function inStock(items) { return (items || []).filter(function (it) { return it.status === 'in_stock'; }); }
  function isFood(it) { return it.kind !== 'tool' && it.kind !== 'space'; }
  function placeOf(it) {
    return PLACES.some(function (p) { return p.id === it.stored_location; }) ? it.stored_location : 'other';
  }

  // ---- decay ----
  function daysLeft(it, now) { var e = parseDay(it.expires_on); return e ? daysBetween(now || today(), e) : null; }
  // The date decides. The freshness word is only used for lines without a date.
  function shelfState(it, now) {
    var d = daysLeft(it, now);
    if (d == null) return it.freshness === 'past' ? 'past' : (it.freshness === 'use soon' || it.freshness === 'use now') ? 'soon' : 'none';
    return d < 0 ? 'past' : d <= RULES.soonDays ? 'soon' : 'ok';
  }
  function isSoon(it, now) { var s = shelfState(it, now); return s === 'soon' || s === 'past'; }
  // Share of the shelf life left, 0 to 100. Needs a start day and an expiry date.
  function lifeLeft(it, now) {
    var start = parseDay(it.stamped_on || it.purchased_on), end = parseDay(it.expires_on);
    if (!start || !end || end <= start) return null;
    return Math.max(0, Math.min(100, Math.round(100 * (end - (now || today())) / (end - start))));
  }

  // ---- usage ----
  function amountUsed(check, item) {
    if (check.action === 'kept' || check.action === 'tossed') return 0;
    if (check.quantity_used != null) return +check.quantity_used;
    return check.action === 'ate' && item.quantity != null ? +item.quantity : 0;   // finished before amounts were logged
  }
  // One entry per food (same name, any line): what was used and tossed in the window, and the daily rate.
  // Only amounts in the same unit are added together, so rates are kept per unit.
  function usageIndex(items, checks, now, windowDays) {
    now = now || today();
    var span = windowDays || RULES.windowDays, from = new Date(now); from.setDate(from.getDate() - span);
    var byId = {}, foods = {};
    (items || []).forEach(function (it) {
      byId[it.id] = it;
      var k = norm(it.name);
      var f = foods[k] = foods[k] || { name: it.name, lines: 0, events: 0, since: null, units: {} };
      f.lines++;
      var start = parseDay(it.purchased_on || it.stamped_on || it.counted_on || it.created_at);
      if (start && (!f.since || start < f.since)) f.since = start;
    });
    (checks || []).forEach(function (c) {
      var it = byId[c.item_id], at = parseDay(c.at);
      if (!it || !at || at < from) return;
      var f = foods[norm(it.name)], u = norm(it.unit);
      f.events++;
      if (at < f.since || !f.since) f.since = at;
      var t = f.units[u] = f.units[u] || { unit: it.unit || '', used: 0, tossed: 0, tossedLines: 0, rate: 0 };
      t.used += amountUsed(c, it);
      if (c.action === 'tossed') { t.tossedLines++; t.tossed += +(c.quantity_used != null ? c.quantity_used : it.quantity) || 0; }
    });
    Object.keys(foods).forEach(function (k) {
      var f = foods[k];
      f.days = Math.max(Math.min(RULES.minSpanDays, span), Math.min(span, f.since ? daysBetween(f.since, now) : 0));
      Object.keys(f.units).forEach(function (u) { f.units[u].rate = f.units[u].used / f.days; });
    });
    return foods;
  }

  // The rate for one line. "Eats per day" typed by hand wins; otherwise it is learned from the ledger.
  function rateOf(it, usage) {
    if (it.daily_rate) return { perDay: +it.daily_rate, source: 'set' };
    var f = usage && usage[norm(it.name)], t = f && f.units[norm(it.unit)];
    return t && t.rate > 0 ? { perDay: t.rate, source: 'learned' } : null;
  }

  // Where a line stands today: the guess of what is left, and how many days it lasts.
  function forecast(it, usage, now) {
    var r = rateOf(it, usage);
    if (it.quantity == null || !r) return null;
    now = now || today();
    var counted = parseDay(it.counted_on), days = counted ? Math.max(0, daysBetween(counted, now)) : 0;
    var left = Math.max(0, it.quantity - r.perDay * days);
    var out = { perDay: r.perDay, source: r.source, left: round1(left), days: days,
      pct: it.quantity > 0 ? Math.round(100 * left / it.quantity) : 0, lasts: Math.floor(left / r.perDay + 1e-9) };
    var exp = daysLeft(it, now);
    out.spare = exp != null && exp >= 0 ? round1(Math.max(0, left - r.perDay * exp)) : 0;   // likely still there on its date
    return out;
  }
  // What a line holds when someone acts on it. A rate set by hand runs without any taps, so the guess
  // stands in for the count. A learned rate comes from the taps, so the recorded quantity is the truth.
  function holding(it, now) {
    if (it.quantity == null) return null;
    var p = it.daily_rate ? forecast(it, null, now) : null;
    return p ? p.left : +it.quantity;
  }

  // ---- restocking ----
  function lowNote(it) { return /running low/i.test(it.notes || ''); }
  // Foods to buy again, most urgent first: { name, unit, quantity, why, days }.
  function restock(items, checks, now) {
    now = now || today();
    var usage = usageIndex(items, checks, now), groups = {}, ended = {}, out = [];
    (items || []).filter(isFood).forEach(function (it) { var k = norm(it.name); (groups[k] = groups[k] || []).push(it); });
    (checks || []).forEach(function (c) { if (!ended[c.item_id] || c.at > ended[c.item_id]) ended[c.item_id] = c.at; });

    Object.keys(groups).forEach(function (k) {
      var all = groups[k], lines = inStock(all), why = null, days = null;
      var last = lines[0] || all.slice().sort(function (a, b) { return String(b.updated_at || '') < String(a.updated_at || '') ? -1 : 1; })[0];
      var rate = rateOf(last, usage);
      if (!lines.length) {
        if (last.status === 'tossed') return;                    // thrown away: buying it again is a choice, not a habit
        var at = parseDay(ended[last.id] || last.updated_at);
        if (!at || daysBetween(at, now) > RULES.windowDays) return;   // finished long ago
        why = 'ran out'; days = -1;
      } else if (rate) {
        var same = lines.filter(function (it) { return norm(it.unit) === norm(last.unit) && it.quantity != null && shelfState(it, now) !== 'past'; });
        var left = same.reduce(function (sum, it) { return sum + forecast(it, usage, now).left; }, 0);
        // Another line in a different unit, or without a count, may still cover it: do not guess.
        if (lines.every(function (it) { return same.indexOf(it) !== -1 || shelfState(it, now) === 'past'; })) {
          days = Math.floor(left / rate.perDay + 1e-9);
          if (days <= RULES.leadDays) why = days <= 0 ? 'about out' : 'about ' + days + (days === 1 ? ' day' : ' days') + ' left';
        }
      }
      if (!why && lines.length && lines.every(function (it) { return it.quantity === 0 || lowNote(it); })) { why = 'running low'; days = 0; }
      if (!why) return;
      out.push({ name: last.name, unit: last.unit || '', why: why, days: days, category: last.category || '',
        quantity: rate ? Math.max(1, Math.ceil(rate.perDay * RULES.coverDays - 1e-9)) : last.quantity > 0 ? +last.quantity : null });
    });
    return out.sort(function (a, b) { return a.days - b.days || a.name.localeCompare(b.name); });
  }

  // Used and tossed per food and unit over the last days, for the usage report.
  function usageReport(items, checks, now, days) {
    var usage = usageIndex(items, checks, now, days), rows = [];
    Object.keys(usage).forEach(function (k) {
      Object.keys(usage[k].units).forEach(function (u) {
        var t = usage[k].units[u];
        if (t.used > 0 || t.tossedLines) rows.push({ name: usage[k].name, unit: t.unit, used: round1(t.used), tossed: round1(t.tossed), tossedLines: t.tossedLines, perWeek: round1(t.rate * 7) });
      });
    });
    return rows.sort(function (a, b) { return b.tossedLines - a.tossedLines || b.used - a.used || a.name.localeCompare(b.name); });
  }

  var api = { RULES: RULES, PLACES: PLACES, pad: pad, today: today, isoDay: isoDay, parseDay: parseDay, daysBetween: daysBetween,
    addDays: addDays, round1: round1, round2: round2, norm: norm, inStock: inStock, isFood: isFood, placeOf: placeOf,
    daysLeft: daysLeft, shelfState: shelfState, isSoon: isSoon, lifeLeft: lifeLeft, usageIndex: usageIndex, rateOf: rateOf,
    forecast: forecast, holding: holding, restock: restock, usageReport: usageReport };
  root.WTCStock = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
