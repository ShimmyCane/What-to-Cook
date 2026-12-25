/* What to Make — what is done to a line: used some, used up, tossed, still here, a new count, ate more or
 * less, a new line, a move. The screens call these; this file draws nothing. Every change of an amount writes
 * the ledger, then the line. Each WTC.act function saves and tells the screens ('pantry'). */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, U = root.WTCUtil;

  function saved() { WTC.persist(); WTC.emit('pantry'); }
  function done(it) { WTC.touch(it); saved(); }
  // The part a hand-set rate says is already gone, so a count that starts from the guess loses nothing.
  function goneSoFar(it) { return it.quantity == null ? 0 : it.quantity - S.holding(it); }

  // A first guess at "how much was used": 100 g or ml, a quarter of a full one, a quarter of a single jar or
  // bottle, otherwise one.
  function step(it) {
    if (/^(g|ml)$/i.test(it.unit || '')) return 100;
    if (it.full_quantity > 0) return S.round2(it.full_quantity / 4);
    return it.quantity != null && it.quantity <= 1 ? 0.25 : 1;
  }

  // A new count. Less than before in the same unit means the difference was used; anything else that changes
  // the record is logged as 'kept', which counts as no use. Also used by Add, when a list names a line that is
  // already here. Saves nothing itself.
  WTC.recount = function (it, quantity, unit) {
    var was = it.quantity, wasUnit = it.unit || '';
    var same = S.norm(unit) === S.norm(wasUnit);
    if (quantity !== was && !(quantity == null && was == null)) {
      if (quantity != null && was != null && quantity < was && same) WTC.log(it, 'ate', was - quantity, 'recount');
      else WTC.log(it, 'kept', null, 'recount, was ' + (was == null ? 'not counted' : (was + ' ' + wasUnit).trim()));
      it.quantity = quantity;
      if (quantity === 0 && S.isConsumable(it)) it.status = 'used_up';
    } else if (!same && quantity != null) {
      WTC.log(it, 'kept', null, 'unit was ' + (wasUnit || 'none'));
    }
    it.unit = unit;
    it.counted_on = WTC.todayIso();
  };

  // A new line. fields: anything a wtc_items row has; the rest is blank. Not saved until the caller says.
  function newLine(fields) {
    var now = WTC.nowIso(), day = WTC.todayIso();
    var row = Object.assign({ id: U.newUuid(), name: '', kind: 'dry', category: '', subcategory: '', quality: 'unknown',
      quantity: null, unit: '', servings_left: null, expires_on: null, freshness: 'unknown', stored_location: 'other',
      purchase_cost: null, notes: '', status: 'in_stock', source: 'manual', raw_text: '', purchased_on: day, counted_on: null,
      daily_rate: null, fav: false, reviewed_on: null, stamped_on: day, fridge_days: null, tracking: 'priority',
      storage_id: null, shelf: 0, position: 0, shape: '', size_label: '', full_quantity: null, keep_quantity: null,
      decay_curve: 'linear', created_at: now, updated_at: now, dirty: true, synced: false }, fields);
    if (row.quantity != null && !row.counted_on) row.counted_on = day;
    WTC.state.items.push(row);
    return row;
  }

  WTC.act = {
    step: step,
    use: function (it, amount) {
      var held = S.holding(it);
      if (!(amount > 0) || held == null || it.status !== 'in_stock') return;
      amount = Math.min(amount, held);
      WTC.log(it, 'ate', goneSoFar(it) + amount);
      it.quantity = S.round2(held - amount);
      it.counted_on = WTC.todayIso();
      if (it.quantity <= 0 && S.isConsumable(it)) it.status = 'used_up';
      done(it);
    },
    finish: function (it) {
      if (it.status !== 'in_stock') return;
      WTC.log(it, 'ate', it.quantity);
      it.status = 'eaten';
      done(it);
    },
    toss: function (it) {
      if (it.status !== 'in_stock') return;
      var gone = goneSoFar(it);
      if (gone > 0) WTC.log(it, 'ate', gone, 'before the rest was tossed');
      WTC.log(it, 'tossed', S.holding(it));
      it.status = 'tossed';
      done(it);
    },
    // "Yes, still here."
    keep: function (it) {
      WTC.log(it, 'kept');
      it.reviewed_on = WTC.todayIso();
      done(it);
    },
    // Feedback on a hand-set rate: the guess becomes the new count, and the rate moves.
    feedback: function (it, kind) {
      if (!it.daily_rate || it.quantity == null) return;
      WTC.log(it, kind, goneSoFar(it));
      it.quantity = S.holding(it);
      it.counted_on = WTC.todayIso();
      if (kind === 'ate_more') it.daily_rate = S.round2(it.daily_rate * 1.25);
      if (kind === 'ate_less') it.daily_rate = S.round2(it.daily_rate * 0.8);
      done(it);
    },
    // How much there is now. A line that had ended and has some again starts from none.
    setAmount: function (it, quantity) {
      if (!(quantity >= 0)) return;
      if (it.status !== 'in_stock') {
        if (!quantity) return;
        it.status = 'in_stock';
        it.quantity = 0;
      }
      WTC.recount(it, S.round2(quantity), it.unit || '');
      done(it);
    },
    // Anything that is not an amount: keep on hand, how it goes off, shelf and so on.
    set: function (it, fields) {
      Object.assign(it, fields);
      done(it);
    },
    add: function (fields) {
      var row = newLine(fields);
      saved();
      return row;
    },
    // [{ id, set }], as WTCStock.moveLine returns them. Moving is not using: no ledger.
    apply: function (changes) {
      changes.forEach(function (c) {
        var it = WTC.find(c.id);
        if (!it) return;
        Object.assign(it, c.set);
        WTC.touch(it);
      });
      saved();
    }
  };
})(window);
