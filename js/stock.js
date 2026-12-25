/* What to Make — stock maths: decay (shelf life), usage (how fast a thing goes), restocking, what to
 * ask "still here?" about, how a line is drawn, and what moving it does.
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
    coverDays: 14,     // suggest buying enough for this many days
    quietDays: 7,      // "Yes, still here" is not asked again for this many days
    staleDays: 90,     // food and supplies without a date: ask when nobody has confirmed them for this long
    keptStaleDays: 365 // the same for kept things (tools)
  };
  var PLACES = [
    { id: 'fridge', icon: '🧊', label: 'Fridge' }, { id: 'freezer', icon: '❄️', label: 'Freezer' },
    { id: 'pantry', icon: '🥫', label: 'Pantry' }, { id: 'kitchen', icon: '🍳', label: 'Kitchen (tools, space)' },
    { id: 'other', icon: '📦', label: 'Unsorted' }
  ];
  // The places everyone starts with. The same rows, ids included, are in supabase/shelves.sql and schema.sql,
  // so a device that has not signed in yet and the database mean the same places.
  var STARTING_PLACES = [
    ['01', 'Fridge', 'fridge', ['Door', 'Top shelf', 'Middle shelf', 'Bottom shelf', 'Crisper drawer']],
    ['02', 'Freezer', 'freezer', ['Top drawer', 'Middle drawer', 'Bottom drawer']],
    ['03', 'Pantry', 'pantry', ['Snacks & breakfast', 'Grains & baking', 'Cans', 'Oils & spreads']],
    ['04', 'Under the sink', 'cabinet', ['Shelf', 'Floor']],
    ['05', 'Supply closet', 'closet', ['Top shelf', 'Middle shelf', 'Bottom shelf']],
    ['06', 'Tool shelf', 'rack', ['Shelf', 'Floor']],
    ['07', 'Attic', 'attic', ['Seasonal', 'Old bedding', 'Bulk supplies']],
    ['08', 'Cleaning shelf', 'rack', ['Top shelf', 'Bottom shelf']],
    ['09', 'Garden shed', 'shed', ['Shelf', 'Floor']],
    ['10', 'Craft shelf', 'rack', ['Top shelf', 'Bottom shelf']],
    ['11', 'Medicine cabinet', 'cabinet', ['Top shelf', 'Middle shelf', 'Bottom shelf']]
  ].map(function (p, i) {
    return { id: '5e1f0000-0000-4000-8000-0000000000' + p[0], name: p[1], type: p[2], shelves: p[3], sort: (i + 1) * 10 };
  });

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
  // Used up and bought again: food and supplies. Tools are kept, and "space" is not a thing.
  function isConsumable(it) { return it.kind !== 'tool' && it.kind !== 'space'; }
  // Can be an ingredient. Supplies (soap, paper, batteries) never are.
  function isFood(it) { return isConsumable(it) && it.kind !== 'supply'; }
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
  // Life left, 0 to 100. Needs a start day and an expiry date. With t the share of that time gone, the line's
  // decay_curve says how it goes off: 'linear' (the default) is 1 - t, 'quadratic' (fine for a while, then fast) 1 - t².
  function lifeLeft(it, now) {
    var start = parseDay(it.stamped_on || it.purchased_on), end = parseDay(it.expires_on);
    if (!start || !end || end <= start) return null;
    var life = 100 * (end - (now || today())) / (end - start);
    if (it.decay_curve === 'quadratic') {
      var gone = Math.max(0, Math.min(1, 1 - life / 100));
      life = 100 * (1 - gone * gone);
    }
    return Math.max(0, Math.min(100, Math.round(life)));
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

  // ---- when a line ended ----
  // The ledger says when. updated_at only stands in for a line without one, because it also changes when a
  // ran-out outline is moved. 'kept' is a check or a correction, not an end.
  function endTimes(checks) {
    var ended = {};
    (checks || []).forEach(function (c) { if (c.action !== 'kept' && (!ended[c.item_id] || String(c.at) > ended[c.item_id])) ended[c.item_id] = String(c.at); });
    return ended;
  }
  function endedAt(it, ended) { return ended[it.id] || it.updated_at; }

  // ---- restocking ----
  function lowNote(it) { return /running low/i.test(it.notes || ''); }
  // What is left of several counts of one thing, used at one rate: each amount joins on the day it was counted.
  function pooled(lines, perDay, now) {
    var left = 0, last = null;
    lines.map(function (it) { return { quantity: +it.quantity, at: parseDay(it.counted_on) || now }; })
      .sort(function (a, b) { return a.at - b.at; })
      .forEach(function (c) {
        if (last) left = Math.max(0, left - perDay * daysBetween(last, c.at));
        left += c.quantity;
        last = c.at;
      });
    return last ? round1(Math.max(0, left - perDay * Math.max(0, daysBetween(last, now)))) : 0;
  }

  // Where a name is short of its number to keep, per unit: [{ unit, total, past, quantity }]. quantity brings it
  // back up to that number. Lines past their date do not count towards it. The number is the largest on the
  // lines in stock; with none in stock, the one on the last line, however it ended.
  function shortOfKeep(lines, last, now) {
    var units = {};
    (lines.length ? lines : [last]).forEach(function (it) { var u = oneUnit(it.unit); (units[u] = units[u] || []).push(it); });
    return Object.keys(units).map(function (u) {
      var here = units[u], unit = here[0].unit || '';
      var keep = Math.max.apply(null, here.map(function (it) { return +it.keep_quantity || 0; }));
      var stocked = inStock(here), good = stocked.filter(function (it) { return shelfState(it, now) !== 'past'; });
      if (!keep || good.some(function (it) { return it.quantity == null; })) return null;      // not counted: do not guess
      var total = round2(good.reduce(function (sum, it) { return sum + amountNow(it, now); }, 0));
      // "Low" or "out" as the shelf says it (drawState).
      if (total >= keep || total > (keep > 1 || isMeasure(unit) ? keep / 3 : 0.25) + 1e-9) return null;
      return { unit: unit, total: total, past: stocked.length > good.length,
        quantity: isMeasure(unit) ? round2(keep - total) : Math.ceil(keep - total - 1e-9) };
    }).filter(Boolean);
  }

  // Food and supplies to buy again, most urgent first: { name, unit, quantity, why, days }.
  function restock(items, checks, now) {
    now = now || today();
    var usage = usageIndex(items, checks, now), groups = {}, ended = endTimes(checks), out = [];
    (items || []).filter(isConsumable).forEach(function (it) { var k = norm(it.name); (groups[k] = groups[k] || []).push(it); });

    Object.keys(groups).forEach(function (k) {
      var all = groups[k], lines = inStock(all), why = null, days = null;
      // A hand-set rate speaks for the name, whichever of its lines carries it.
      var last = lines.filter(function (it) { return it.daily_rate; })[0] || lines[0] ||
        all.slice().sort(function (a, b) { return String(endedAt(b, ended) || '') < String(endedAt(a, ended) || '') ? -1 : 1; })[0];
      var rate = rateOf(last, usage);
      if (!lines.length) {
        var at = parseDay(endedAt(last, ended));
        // Thrown away, or finished long ago: buying it again is a choice, not a habit (a number to keep still counts).
        if (last.status !== 'tossed' && at && daysBetween(at, now) <= RULES.windowDays) { why = 'ran out'; days = -1; }
      } else if (rate) {
        var same = lines.filter(function (it) { return sameUnit(it.unit, last.unit) && it.quantity != null && shelfState(it, now) !== 'past'; });
        var left = pooled(same, rate.perDay, now);
        // Another line in a different unit, or without a count, may still cover it: do not guess.
        if (lines.every(function (it) { return same.indexOf(it) !== -1 || shelfState(it, now) === 'past'; })) {
          days = Math.floor(left / rate.perDay + 1e-9);
          if (days <= RULES.leadDays) why = days <= 0 ? 'about out' : 'about ' + days + (days === 1 ? ' day' : ' days') + ' left';
        }
      }
      if (!why && lines.length && lines.every(function (it) { return it.quantity === 0 || lowNote(it); })) { why = 'running low'; days = 0; }
      // One entry per name. A shortage against the number to keep sets the amount, and the reason if there is none yet.
      var shorts = shortOfKeep(lines, last, now);
      var short = shorts.filter(function (x) { return sameUnit(x.unit, last.unit); })[0] ||
        shorts.sort(function (a, b) { return a.total - b.total || a.unit.localeCompare(b.unit); })[0];
      if (!why && short) {
        why = short.total ? 'running low' : short.past ? 'about out' : 'ran out';
        days = why === 'ran out' ? -1 : 0;
      }
      if (!why) return;
      // What there was last time: all the lines in that unit, so that putting two together changes nothing.
      var had = !lines.length ? +last.quantity : round2(lines.reduce(function (sum, it) {
        return sum + (sameUnit(it.unit, last.unit) ? +it.quantity || 0 : 0);
      }, 0));
      out.push({ name: last.name, unit: (short || last).unit || '', why: why, days: days, category: last.category || '',
        quantity: short ? short.quantity : rate ? Math.max(1, Math.ceil(rate.perDay * RULES.coverDays - 1e-9)) : had > 0 ? had : null });
    });
    return out.sort(function (a, b) { return a.days - b.days || a.name.localeCompare(b.name); });
  }

  // ---- "still here?" ----
  // The last day someone had it in hand: a "Yes", a count, or the day it came in.
  function lastSeen(it) {
    return [it.reviewed_on, it.counted_on, it.stamped_on, it.purchased_on, it.created_at].reduce(function (best, s) {
      var d = parseDay(s);
      return d && (!best || d > best) ? d : best;
    }, null);
  }
  // Should the app ask about this line? null, or { why, days }:
  //   'past'  its date passed, days ago
  //   'gone'  the use rate says none is left; days since it was counted
  //   'stale' nobody has confirmed it for days (food and supplies only when undated)
  // "Yes" is a 'kept' ledger row and reviewed_on = today; that keeps it quiet for RULES.quietDays.
  function askAbout(it, usage, now) {
    now = now || today();
    if (it.status !== 'in_stock' || it.kind === 'space') return null;
    if (it.quantity != null && +it.quantity === 0) return null;      // counted as none: nothing to ask
    var yes = parseDay(it.reviewed_on);
    if (yes && daysBetween(yes, now) < RULES.quietDays) return null;
    var counted = parseDay(it.counted_on), since = counted ? daysBetween(counted, now) : 0, left = daysLeft(it, now);
    // A count made after the date passed is an answer too.
    if (left != null && left < 0 && !(counted && counted > parseDay(it.expires_on) && since < RULES.quietDays)) {
      return { why: 'past', days: -left };
    }
    var rate = rateOf(it, usage);
    if (rate && it.quantity > 0 && rate.perDay * since >= it.quantity - 1e-9) return { why: 'gone', days: since };
    var kept = it.kind === 'tool', seen = lastSeen(it);
    if (seen && (kept || !it.expires_on)) {
      var age = daysBetween(seen, now);
      if (age >= (kept ? RULES.keptStaleDays : RULES.staleDays)) return { why: 'stale', days: age };
    }
    return null;
  }

  // ---- the picture of a line ----
  // holding() to two decimals, so that a quarter stays a quarter in the picture and in a move.
  function amountNow(it, now) {
    if (it.quantity == null) return null;
    var counted = parseDay(it.counted_on), days = counted ? Math.max(0, daysBetween(counted, now)) : 0;
    return it.daily_rate ? round2(Math.max(0, it.quantity - it.daily_rate * days)) : +it.quantity;
  }
  // Weights and volumes: the amount is not a number of things.
  var MEASURE = /^(mg|g|grams?|kg|kilo(gram)?s?|oz|ounces?|fl ?oz|lbs?|pounds?|ml|milli(litre|liter)s?|cl|dl|l|lit(re|er)s?|gal|gallons?|qts?|quarts?|pts?|pints?)$/;
  function isMeasure(unit) { return MEASURE.test(norm(unit).replace(/\./g, '')); }

  /* drawState(item, usage, now) -> what the drawing layer needs. No pictures, no words:
   * { single:  true = one container, or a measured amount ("How full?"); false = counted things ("How many?")
   *   count:   amount held, in the line's unit (for the label and "×N"); null = not counted
   *   keep:    keep_quantity, or null
   *   whole:   full containers to draw
   *   part:    fill of the one part-full container, 0 < part < 1; 0 = there is none
   *   level:   single only: 0 to 1; null = unknown (also null when single is false)
   *   ghost:   dashed outlines to draw after them
   *   counted: false = no amount recorded
   *   out:     none left (or the line is no longer in stock)
   *   low:     running low (never for tools, never together with out)
   *   check:   show "?": not counted, or ask is set
   *   ask:     null | 'past' | 'gone' | 'stale' (askAbout's why)
   *   days:    for the days tag: days to the date when it is RULES.soonDays or less (negative = past), else null
   *   soon:    use soon or past, by date or (undated lines) the freshness word
   *   past:    past its date }
   * A single container of unknown level is { whole: 1, part: 0, level: null }: draw it plain.
   * Lines with none of the new fields work: no full_quantity, no keep_quantity. */
  function drawState(it, usage, now) {
    now = now || today();
    var here = it.status === 'in_stock', held = here ? amountNow(it, now) : 0;
    var full = it.full_quantity > 0 ? +it.full_quantity : null, keep = it.keep_quantity > 0 ? +it.keep_quantity : null;
    var measured = isMeasure(it.unit);
    var single = full != null || measured || held == null || (isConsumable(it) && held <= 1 && !(keep > 1));
    var out = held === 0;
    var d = { single: single, count: held, keep: keep, whole: 0, part: 0, level: null, ghost: 0,
      counted: held != null, out: out, low: false, check: false, ask: null, days: null, soon: false, past: false };

    if (single) {
      var level = held == null ? null : out ? 0 : full ? held / full : measured ? null : held;
      if (level != null) level = out ? 0 : Math.max(0.01, Math.min(1, round2(level)));
      d.level = level;
      if (out) d.ghost = 1;
      else if (level == null || level === 1) d.whole = 1;
      else d.part = level;
    } else {
      var whole = Math.floor(held + 1e-6), part = round2(held - whole);
      if (part >= 1) { whole++; part = 0; }
      if (held > 0 && !whole && part <= 0) part = 0.01;
      d.whole = whole;
      d.part = Math.max(0, part);
      var drawn = whole + (d.part > 0 ? 1 : 0), places = keep ? Math.ceil(keep - 1e-9) : 0;
      d.ghost = Math.max(0, (drawn || places ? places : 1) - drawn);
    }

    if (!out && isConsumable(it)) {
      // With a number to keep: a third of it or less. A keep of 1 is one container, so a quarter of that.
      d.low = lowNote(it) || (keep && (keep > 1 || measured) ? held != null && held <= keep / 3 + 1e-9
        : d.level != null && d.level <= 0.25);
    }
    if (here && !out) {
      var state = shelfState(it, now), left = daysLeft(it, now);
      d.soon = state === 'soon' || state === 'past';
      d.past = state === 'past';
      if (left != null && left <= RULES.soonDays) d.days = left;
    }
    var ask = askAbout(it, usage, now);
    d.ask = ask ? ask.why : null;
    d.check = !!ask || (here && held == null);
    return d;
  }

  // ---- places and moving ----
  // Where a line shows: its own place, or (no storage_id, or that place is gone) the first place of the
  // type named by stored_location. null = Unsorted ('kitchen' and 'other' have no default place).
  function storageOf(it, places) {
    var all = (places || []).slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name)); });
    var own = all.filter(function (p) { return it.storage_id && p.id === it.storage_id; })[0];
    return own || all.filter(function (p) { return p.type === placeOf(it); })[0] || null;
  }
  // The note Add writes beside a date it guessed (js/capture.js).
  var GUESS_NOTE = /\s*Expiry from the food list: keeps about [\d.]+ days? in the fridge \(\?\)\./i;
  // A date the app worked out from fridge_days, not one typed by hand: the note is there and the date still fits.
  function guessedDate(it) {
    var from = it.stamped_on || it.purchased_on;
    return !!(it.expires_on && from && it.fridge_days != null && it.fridge_days !== '' &&
      GUESS_NOTE.test(it.notes || '') && addDays(from, +it.fridge_days) === it.expires_on);
  }
  // "bag" and "bags" are one unit; nothing is ever converted.
  function oneUnit(u) {
    u = norm(u).replace(/\.$/, '');
    return u === 'loaves' ? 'loaf' : u.replace(/(ch|sh|x|ss)es$/, '$1').replace(/([^s])s$/, '$1');
  }
  function sameUnit(a, b) { return oneUnit(a) === oneUnit(b); }
  var BLANK = { storage_id: null, shelf: 0, position: 0, stored_location: '', status: 'in_stock', quantity: null, unit: '',
    expires_on: null, notes: '', counted_on: null, daily_rate: null, full_quantity: null, keep_quantity: null,
    shape: '', size_label: '', category: '', fav: false };
  function change(line, set) {
    var was = {};
    Object.keys(set).forEach(function (k) { was[k] = line[k] === undefined ? BLANK[k] : line[k]; });
    return { id: line.id, set: set, was: was };
  }

  /* moveLine(item, to, items, places, now) -> what moving a line changes. Nothing is altered here.
   *   to:     { place: a wtc_storage row (null = Unsorted), shelf: index from the top, position: order on it }
   *   items:  every line; places: every wtc_storage row
   * returns { ok, why, into, changes }
   *   ok true:  changes = [{ id, set, was }]. For each: Object.assign(line, set), then WTC.touch(line).
   *             NO ledger row, ever: moving is not using. Undo: Object.assign(line, was) and touch.
   *             into = null for a plain move (one change). Otherwise the id of the line it was added to
   *             (two changes: the moved line, now 'used_up' with quantity 0, in the new place; then that line,
   *             which keeps its own shelf and position).
   *   ok false: changes = [], into = the line in the way, why:
   *             'unit'  both are counted, in different units. The database allows one line per name, date and
   *                     place, and nothing is converted: recount one in the other's unit, then move.
   *             'count' one is counted and the other is not, so the total is unknown: count it first.
   * A line with none left joins in whatever its unit (the other line's amount and unit stand), unless it has a
   * number to keep, which would be lost: 'unit'. Of two numbers to keep, the larger stands.
   * Into a freezer, a date guessed from fridge_days is dropped; a typed date stays. */
  function moveLine(it, to, items, places, now) {
    now = now || today();
    var place = to.place || null, type = place && place.type;
    var location = type === 'fridge' || type === 'freezer' || type === 'pantry' ? type : it.stored_location === 'kitchen' ? 'kitchen' : 'other';
    var set = { storage_id: place ? place.id : null, shelf: to.shelf || 0, position: to.position || 0, stored_location: location };
    if (location === 'freezer' && guessedDate(it)) {
      set.expires_on = null;
      set.notes = it.notes.replace(GUESS_NOTE, '').trim();
    }
    var expires = ('expires_on' in set ? set.expires_on : it.expires_on) || null;
    var twins = it.status !== 'in_stock' ? [] : (items || []).filter(function (o) {
      if (o.id === it.id || o.status !== 'in_stock' || norm(o.name) !== norm(it.name) || (o.expires_on || null) !== expires) return false;
      var there = storageOf(o, places);
      return place ? !!there && there.id === place.id : !there && placeOf(o) === placeOf(set);
    });
    var target = twins.filter(function (o) { return place && o.storage_id === place.id; })[0] || twins[0];
    if (!target) return { ok: true, why: null, into: null, changes: [change(it, set)] };

    var a = amountNow(target, now), b = amountNow(it, now);
    function refuse(why) { return { ok: false, why: why, into: target.id, changes: [] }; }
    if (a !== 0 && b !== 0) {
      if ((a == null) !== (b == null)) return refuse('count');
      if (a != null && !sameUnit(it.unit, target.unit)) return refuse('unit');
    }
    var units = sameUnit(it.unit, target.unit);
    if (!units && ((a === 0 && target.keep_quantity > 0) || (b === 0 && it.keep_quantity > 0))) return refuse('unit');
    var sum = {}, otherUnit = a === 0 && b !== 0 && !units;
    if (b !== 0) {
      if (a === 0) {
        sum.quantity = b;
        sum.unit = it.unit || '';
        sum.counted_on = it.daily_rate ? isoDay(now) : it.counted_on || null;    // b is today's guess, or a count
      } else if (a != null) {
        // Added to the recorded amount, so a hand-set rate's guess rises by exactly what came in.
        sum.quantity = round2(+target.quantity + b);
        // Two counts: the older date holds for both, or a learned rate would forget the days in between.
        if (!target.daily_rate && it.counted_on && (!target.counted_on || it.counted_on < target.counted_on)) sum.counted_on = it.counted_on;
      }
      if (it.daily_rate && !target.daily_rate && b != null) {
        sum.daily_rate = +it.daily_rate;
        sum.counted_on = isoDay(now);
      }
      // "Running low" stays only if both were: otherwise Restock would change.
      if (lowNote(target) && !lowNote(it)) sum.notes = target.notes.replace(/running low(\s*\(from:[^)]*\))?/ig, '').trim();
      if (a === 0 && lowNote(it) && !lowNote(target)) sum.notes = ((target.notes || '') + ' running low').trim();
    }
    (units ? ['shape', 'category', 'fav', 'full_quantity', 'size_label'] : ['shape', 'category', 'fav']).forEach(function (k) {
      if (!target[k] && it[k]) sum[k] = it[k];
    });
    if (units && it.keep_quantity != null && (target.keep_quantity == null || +it.keep_quantity > +target.keep_quantity)) {
      sum.keep_quantity = it.keep_quantity;
    }
    if (otherUnit) {      // what was said in the old unit no longer fits
      ['full_quantity', 'keep_quantity', 'daily_rate'].forEach(function (k) { sum[k] = it[k] || null; });
      sum.size_label = it.size_label || '';
    }
    set.status = 'used_up';
    set.quantity = 0;
    return { ok: true, why: null, into: target.id, changes: [change(it, set), change(target, sum)] };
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

  var api = { RULES: RULES, PLACES: PLACES, STARTING_PLACES: STARTING_PLACES, pad: pad, today: today, isoDay: isoDay, parseDay: parseDay,
    daysBetween: daysBetween, addDays: addDays, round1: round1, round2: round2, norm: norm, inStock: inStock,
    isConsumable: isConsumable, isFood: isFood, placeOf: placeOf, daysLeft: daysLeft, shelfState: shelfState, isSoon: isSoon,
    lifeLeft: lifeLeft, usageIndex: usageIndex, rateOf: rateOf, forecast: forecast, holding: holding, restock: restock,
    usageReport: usageReport, endTimes: endTimes, endedAt: endedAt, askAbout: askAbout, isMeasure: isMeasure, drawState: drawState, storageOf: storageOf,
    guessedDate: guessedDate, sameUnit: sameUnit, moveLine: moveLine };
  root.WTCStock = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
