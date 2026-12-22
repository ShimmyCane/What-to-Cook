/* What to Cook — the Kitchen screen: stock cards, swipe check-ins, and logging what was used. */
(function (root) {
  'use strict';
  var WTC = root.WTC, S = root.WTCStock, U = root.WTCUtil, $ = WTC.$, el = U.el, button = U.button;
  var items = WTC.state.items, checks = WTC.state.checks;
  var usage = {};        // worked out once per draw (WTCStock.usageIndex)
  var groupOpen = {};    // which places are unfolded

  // ---- which cards, in what order ----
  function inCleanup(it) {
    return it.status === 'in_stock' && S.isFood(it) && it.reviewed_on !== WTC.todayIso() && S.isSoon(it);
  }
  function cleanupItems() {
    function days(it) { var d = S.daysLeft(it); return d == null ? 1e9 : d; }
    return items.filter(inCleanup).sort(function (a, b) { return days(a) - days(b); });
  }
  // Low-priority items (eggs, bread, wines) come after the others of their category.
  function isLow(it) { return it.tracking ? it.tracking === 'low' : /^LOW PRIORITY/i.test(it.notes || ''); }
  function matches(it, q) { return !q || [it.name, it.category, it.notes].join(' ').toLowerCase().indexOf(q) !== -1; }
  // By category, then priority, favourites, how often the food is used, and name.
  function byShelf(a, b) {
    function often(it) { var f = usage[S.norm(it.name)]; return f ? f.lines + f.events : 0; }
    return (a.category || '~').localeCompare(b.category || '~') || isLow(a) - isLow(b) ||
      !!b.fav - !!a.fav || often(b) - often(a) || a.name.localeCompare(b.name);
  }

  function describe(it) {
    var bits = [], f = S.forecast(it, usage), d = S.daysLeft(it);
    if (it.quantity != null) bits.push(S.round1(it.quantity) + (it.unit ? ' ' + it.unit : ''));
    if (it.stored_location) bits.push(it.stored_location === 'other' ? 'unsorted' : it.stored_location);
    if (isLow(it)) bits.push('lower priority');
    if (f && f.source === 'set') bits.push('about ' + f.left + ' left (' + f.pct + '%, a guess)');
    if (f) bits.push('uses about ' + (f.perDay >= 1 ? S.round1(f.perDay) + ' a day' : S.round1(f.perDay * 7) + ' a week') + ', lasts ' + f.lasts + (f.lasts === 1 ? ' day' : ' days'));
    if (d != null) bits.push(d < 0 ? 'past its date' : d === 0 ? 'use today' : 'use by ' + it.expires_on);
    if (f && f.spare > 0) bits.push('about ' + f.spare + ' may be left over by then');
    var counted = S.parseDay(it.counted_on), age = counted ? S.daysBetween(counted, S.today()) : 0;
    if (age >= 7) bits.push('last checked ' + age + ' days ago');
    return bits.join(' · ');
  }

  // ---- drawing ----
  function renderAll(openId) {
    usage = S.usageIndex(items, checks);
    renderCleanup();
    renderGroups();
    if (openId) openCard(openId);
  }
  function renderCleanup() {
    var list = cleanupItems(), ul = $('cleanup');
    ul.textContent = '';
    list.forEach(function (it) { ul.appendChild(card(it, true)); });
    $('cleanCount').textContent = String(list.length);
    $('cleanEmpty').hidden = list.length > 0;
    WTC.setPanel($('cleanupPanel'), list.length > 0);
  }
  function renderGroups() {
    var box = $('groups'), q = $('kitchenSearch').value.trim().toLowerCase();
    // A search is "do we have it?": every line in stock counts, use-soon ones too.
    var pool = items.filter(function (it) { return it.status === 'in_stock' && (q || !inCleanup(it)) && matches(it, q); });
    $('cleanupPanel').hidden = !!q;
    box.textContent = '';
    S.PLACES.forEach(function (p) {
      var list = pool.filter(function (it) { return S.placeOf(it) === p.id; }).sort(byShelf);
      if (!list.length) return;
      var sec = el('section', 'panel'), head = button('panelHead'), body = el('div', 'panelBody'), ul = el('ul', 'cards');
      head.appendChild(el('span', '', p.icon)); head.appendChild(el('span', 'grow', p.label + ' (' + list.length + ')')); head.appendChild(el('span', 'mark'));
      var last = null;
      list.forEach(function (it) {
        var cat = it.category || 'Uncategorised';
        if (cat !== last) ul.appendChild(el('li', 'catHead', last = cat));
        ul.appendChild(card(it, false));
      });
      body.appendChild(ul); sec.appendChild(head); sec.appendChild(body); box.appendChild(sec);
      WTC.setPanel(sec, !!q || !!groupOpen[p.id]);
      sec.addEventListener('panel', function () { groupOpen[p.id] = sec.dataset.collapsed !== 'true'; });
    });
    $('kitchenTotal').textContent = S.inStock(items).length + ' in stock' + (q ? ' · ' + pool.length + ' match' : '') + '. Tap a place to open it.';
    $('groupsEmpty').hidden = pool.length > 0;
    $('groupsEmpty').textContent = q ? 'Not in stock.' : 'Nothing in stock here. Use 🎙️ Add.';
    renderGone(q);
  }
  // Food that matches the search and has no line in stock: what happened to it, and when.
  function renderGone(q) {
    var box = $('gone');
    box.textContent = '';
    if (!q) return;
    var here = {}, last = {};
    S.inStock(items).forEach(function (it) { here[S.norm(it.name)] = true; });
    items.filter(function (it) { return it.status !== 'in_stock' && S.isFood(it) && !here[S.norm(it.name)] && matches(it, q); })
      .forEach(function (it) {
        var k = S.norm(it.name);
        if (!last[k] || String(it.updated_at || '') > String(last[k].updated_at || '')) last[k] = it;
      });
    Object.keys(last).sort().forEach(function (k) {
      var it = last[k], li = el('li', 'slot'), txt = el('div', 'grow'), day = S.parseDay(it.updated_at);
      txt.appendChild(el('div', 'sname', it.name));
      txt.appendChild(el('div', 'meta', (it.status === 'tossed' ? 'tossed' : 'finished') + (day ? ' on ' + S.isoDay(day) : '')));
      var add = button('tiny', '🛒', function () { WTC.addToShopping([{ name: it.name, unit: it.unit }]); add.textContent = '🛒 On the list'; });
      add.setAttribute('aria-label', 'Add ' + it.name + ' to the shopping list');
      li.appendChild(txt); li.appendChild(add); box.appendChild(li);
    });
  }

  var PLACE_OPTIONS = S.PLACES.map(function (p) { return '<option value="' + p.id + '">' + p.label + '</option>'; }).join('');
  var FORM =
    '<div class="pair">' +
      '<label>Quantity now<input type="number" step="any" min="0" inputmode="decimal" class="fq"></label>' +
      '<label>Unit<input type="text" class="fu" list="units" autocomplete="off"></label>' +
    '</div><p class="hint">A lower quantity in the same unit is logged as used.</p>' +
    '<div class="pair">' +
      '<label>Eats per day<input type="number" step="any" min="0" inputmode="decimal" class="fr" placeholder="blank: learned"></label>' +
      '<label>Expiry date<input type="date" class="fe"></label>' +
    '</div>' +
    '<label>Place<select class="fp">' + PLACE_OPTIONS + '</select></label>' +
    '<label>Tracking<select class="ft"><option value="priority">Priority</option><option value="low">Lower priority (revisit now and then)</option></select></label>' +
    '<label>Notes<textarea class="fn" rows="2"></textarea></label>' +
    '<div class="row wrap saves"><button type="button" class="primary" data-save="stay">Save</button></div>';

  // A first guess at "how much": a quarter of a single jar or bottle, 100 g or ml, otherwise one.
  function step(it) { return /^(g|ml)$/i.test(it.unit || '') ? 100 : it.quantity <= 1 ? 0.25 : 1; }

  function card(it, cleanup) {
    var li = el('li', 'card' + (cleanup ? ' clean' : '') + (it.fav ? ' fav' : ''));
    li.dataset.id = it.id;
    li.innerHTML =
      '<span class="hintSwipe l">Finished / tossed ←</span><span class="hintSwipe r">→ Remain</span>' +
      '<div class="head"><span class="star"></span><span class="name"></span></div><div class="meta"></div>' +
      '<div class="choice" hidden>' +
        '<button type="button" class="tiny" data-act="ate">✅ Finished it</button>' +
        '<button type="button" class="tiny warm" data-act="tossed">🗑️ Tossed</button>' +
        '<button type="button" class="tiny" data-act="back">Back</button>' +
      '</div><div class="acts"></div>' +
      '<details><summary>Details and quantity</summary><div class="form"></div></details>';
    li.querySelector('.star').textContent = it.fav ? '⭐' : '☆';
    li.querySelector('.name').textContent = it.name;
    var meta = li.querySelector('.meta'), life = S.lifeLeft(it);
    meta.textContent = describe(it) || 'no details yet';
    if (life != null && S.isFood(it)) {
      var bar = el('div', 'life ' + S.shelfState(it)), fill = el('i');
      bar.title = life + '% of its shelf life left'; fill.style.width = life + '%';
      bar.appendChild(fill); meta.after(bar);
    }

    var acts = li.querySelector('.acts');
    function act(text, key, value) { var b = button('tiny', text); b.dataset[key] = value; acts.appendChild(b); return b; }
    if (S.isFood(it)) {
      if (S.holding(it) > 0) {
        var amount = el('input', 'amount');
        amount.type = 'number'; amount.min = '0'; amount.step = 'any'; amount.inputMode = 'decimal';
        amount.value = String(step(it)); amount.setAttribute('aria-label', 'Amount used' + (it.unit ? ', ' + it.unit : ''));
        acts.appendChild(amount);
        act('Used', 'act', 'use');
      }
      act('🛒', 'act', 'shop').setAttribute('aria-label', 'Add to the shopping list');
      if (it.daily_rate && it.quantity != null) {
        act('Ate more', 'fb', 'ate_more'); act('About right', 'fb', 'ate_about_right'); act('Ate less', 'fb', 'ate_less');
      }
    }

    var f = li.querySelector('.form');
    f.innerHTML = FORM;
    if (cleanup) { var next = button('primary', 'Save and next ▸'); next.dataset.save = 'next'; f.querySelector('.saves').appendChild(next); }
    f.querySelector('.fq').value = it.quantity == null ? '' : String(it.quantity);
    f.querySelector('.fu').value = it.unit || '';
    f.querySelector('.fr').value = it.daily_rate == null ? '' : String(it.daily_rate);
    f.querySelector('.fe').value = it.expires_on || '';
    f.querySelector('.fp').value = S.placeOf(it);
    f.querySelector('.fn').value = it.notes || '';
    f.querySelector('.ft').value = isLow(it) ? 'low' : 'priority';

    attachSwipe(li, it);
    return li;
  }

  function openCard(id) {
    var li = document.querySelector('.card[data-id="' + id + '"]');
    if (!li) return;
    var sec = li.closest('.panel');
    if (sec && sec.dataset.collapsed === 'true') sec.querySelector('.panelHead').click();
    li.querySelector('details').open = true;
    li.scrollIntoView({ block: 'center', behavior: 'smooth' });
    li.querySelector('.fq').focus();
  }

  // ---- actions: each one writes the ledger, then the line ----
  function done(it, openId) {
    WTC.touch(it);
    WTC.persist();
    renderAll(openId);
  }
  // The part a hand-set rate says is already gone, so a count that starts from the guess loses nothing.
  function goneSoFar(it) { return it.quantity == null ? 0 : it.quantity - S.holding(it); }

  function use(it, amount) {
    var held = S.holding(it);
    if (!(amount > 0) || held == null) return;
    amount = Math.min(amount, held);
    WTC.log(it, 'ate', goneSoFar(it) + amount);
    it.quantity = S.round2(held - amount);
    it.counted_on = WTC.todayIso();
    if (it.quantity <= 0) it.status = 'used_up';
    done(it);
  }
  function finish(it) {
    WTC.log(it, 'ate', it.quantity);
    it.status = 'eaten';
    done(it);
  }
  function toss(it) {
    var gone = goneSoFar(it);
    if (gone > 0) WTC.log(it, 'ate', gone, 'before the rest was tossed');
    WTC.log(it, 'tossed', S.holding(it));
    it.status = 'tossed';
    done(it);
  }
  function keep(it) {
    WTC.log(it, 'kept');
    it.reviewed_on = WTC.todayIso();
    done(it);
  }
  // Feedback on a hand-set rate: the guess becomes the new count, and the rate moves.
  function feedback(it, kind) {
    WTC.log(it, kind, goneSoFar(it));
    it.quantity = S.holding(it);
    it.counted_on = WTC.todayIso();
    if (kind === 'ate_more') it.daily_rate = S.round2(it.daily_rate * 1.25);
    if (kind === 'ate_less') it.daily_rate = S.round2(it.daily_rate * 0.8);
    done(it);
  }
  // A new count. Less than before in the same unit means the difference was used.
  // Also used by Add, when a list names a line that is already here.
  WTC.recount = function (it, quantity, unit) {
    if (quantity !== it.quantity) {
      if (quantity != null && it.quantity != null && quantity < it.quantity && S.norm(unit) === S.norm(it.unit)) {
        WTC.log(it, 'ate', it.quantity - quantity, 'recount');
      }
      it.quantity = quantity;
      if (quantity === 0 && S.isFood(it)) it.status = 'used_up';
    }
    it.unit = unit;
    it.counted_on = WTC.todayIso();
  };

  function saveForm(li, it, goNext) {
    var nextId = null;
    if (goNext) {
      var ids = cleanupItems().map(function (x) { return x.id; });
      nextId = ids[ids.indexOf(it.id) + 1] || null;
    }
    function val(cls) { return li.querySelector('.' + cls).value.trim(); }
    function num(cls) { var n = parseFloat(val(cls)); return isNaN(n) || n < 0 ? null : n; }
    if (num('fq') !== it.quantity || val('fu') !== (it.unit || '')) WTC.recount(it, num('fq'), val('fu'));
    it.daily_rate = num('fr') || null;
    if (it.daily_rate && !it.counted_on) it.counted_on = WTC.todayIso();
    it.expires_on = val('fe') || null;
    it.stored_location = val('fp');
    it.notes = val('fn');
    it.tracking = val('ft');
    done(it, goNext ? nextId : it.id);
    $('cleanHint').hidden = !(goNext && !nextId);
    $('cleanHint').textContent = 'That was the last one in Use soon. ✅';
  }

  // ---- swipe: left = finished or tossed (choose), right = remain, tap = favourite ----
  function attachSwipe(li, it) {
    var startX = null, dx = 0, pid = null;
    function show(x) {
      li.style.transform = x ? 'translateX(' + Math.max(-120, Math.min(120, x)) + 'px)' : '';
      li.querySelector('.hintSwipe.l').style.opacity = x < -40 ? 1 : 0;
      li.querySelector('.hintSwipe.r').style.opacity = x > 40 ? 1 : 0;
    }
    li.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, input, select, textarea, summary, details, label')) return;
      startX = e.clientX; dx = 0; pid = e.pointerId;
      try { li.setPointerCapture(pid); } catch (err) { /* older browsers: swipe still works without capture */ }
    });
    li.addEventListener('pointermove', function (e) {
      if (startX == null || e.pointerId !== pid) return;
      dx = e.clientX - startX;
      show(dx);
    });
    function end(e) {
      if (startX == null || e.pointerId !== pid) return;
      startX = null; pid = null;
      show(0);
      if (e.type === 'pointercancel') return;
      if (Math.abs(dx) < 10) { it.fav = !it.fav; done(it); }
      else if (dx < -80) li.querySelector('.choice').hidden = false;
      else if (dx > 80) keep(it);
    }
    li.addEventListener('pointerup', end);
    li.addEventListener('pointercancel', end);
  }

  // One listener for every card button, so new cards need no wiring.
  $('tab-pantry').addEventListener('click', function (e) {
    var b = e.target.closest('button'), li = b && b.closest('.card'), it = li && WTC.find(li.dataset.id);
    if (!it) return;
    if (b.dataset.save) saveForm(li, it, b.dataset.save === 'next');
    else if (b.dataset.fb) feedback(it, b.dataset.fb);
    else if (b.dataset.act === 'back') li.querySelector('.choice').hidden = true;
    else if (b.dataset.act === 'ate') finish(it);
    else if (b.dataset.act === 'tossed') toss(it);
    else if (b.dataset.act === 'use') use(it, parseFloat(li.querySelector('.amount').value));
    else if (b.dataset.act === 'shop') { WTC.addToShopping([{ name: it.name, unit: it.unit }]); b.textContent = '🛒 On the list'; }
  });

  $('kitchenSearch').addEventListener('input', renderGroups);
  WTC.on('pantry', function () { renderAll(); });
})(window);
