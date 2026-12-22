/* What to Cook — core: the shared state, storage, errors, the ledger, and the events that
 * screens use to talk to each other. Loaded before every screen.
 * WTC.state arrays are never replaced, only refilled: modules keep references to them. */
(function (root) {
  'use strict';
  var S = root.WTCStock, Store = root.WTCStore, U = root.WTCUtil;
  var KEY = {
    items: 'wtc.items', checks: 'wtc.checkins', transcripts: 'wtc.transcripts', shopping: 'wtc.shopping',
    members: 'wtc.members', notes: 'wtc.notes', errors: 'wtc.showErrors', foods: 'wtc.foods',
    recipeFav: 'wtc.recipeFav', recipeStart: 'wtc.recipeStart', recipeTrials: 'wtc.recipeTrials'
  };
  function $(id) { return document.getElementById(id); }
  function nowIso() { return new Date().toISOString(); }
  function todayIso() { return S.isoDay(S.today()); }

  // ---- errors: kept at the bottom, shown only when the user opts in ----
  var errorLog = root.WTCErrors.create(function (lines) {
    var panel = $('errorPanel');
    panel.hidden = !(Store.read(KEY.errors, false) === true && lines.length);
    panel.textContent = lines.join('\n');
  }, 20);
  function reportError(msg) { errorLog.report(msg); }

  // ---- state and storage ----
  function write(key, value) { return Store.write(key, value, reportError); }
  function load(key) { return Store.readList(key, reportError); }
  var state = { items: load(KEY.items), checks: load(KEY.checks), transcripts: load(KEY.transcripts),
    shopping: load(KEY.shopping), members: load(KEY.members), notes: load(KEY.notes), foods: load(KEY.foods) };
  if (!state.members.length) state.members.push('Me');
  // Rows saved before sync existed are not on the server yet.
  state.items.forEach(function (it) { if (it.synced === undefined) { it.synced = false; it.dirty = true; } });

  function refill(list, rows) { list.length = 0; rows.forEach(function (r) { list.push(r); }); }
  function saveLocal() { ['items', 'checks', 'transcripts', 'shopping', 'notes'].forEach(function (k) { write(KEY[k], state[k]); }); }
  function persist() { saveLocal(); if (WTC.sync) WTC.sync.queue(); }
  function touch(row) { row.updated_at = nowIso(); row.dirty = true; }
  function find(id) { return state.items.find(function (it) { return it.id === id; }); }

  // ---- the ledger: every use, toss and check goes through here ----
  function log(item, action, amount, why) {
    var member = $('member').value || state.members[0];
    state.checks.push({ id: U.newUuid(), item_id: item.id, action: action, quantity_used: amount == null ? null : S.round2(amount),
      note: 'by ' + member + (why ? ' (' + why + ')' : ''), at: nowIso(), synced: false });
  }

  // ---- data files, loaded once and shared by the recipe book, Prep and Week ----
  var files = {};
  function loadJson(path) {
    return files[path] = files[path] || fetch(path + '?v=' + root.WTC_CONFIG.version).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  // ---- events: screens listen for what they need; nothing calls another screen directly ----
  var listeners = {};
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); }
  function emit(name) { (listeners[name] || []).forEach(function (fn) { fn(); }); }

  // ---- tabs: a screen draws itself when its 'tab:<name>' event fires ----
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.id !== 'tab-' + name; });
    emit('tab:' + name);
  }
  function isShown(name) { return !$('tab-' + name).hidden; }
  document.querySelectorAll('.tab').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });

  // ---- the page shell: the settings drawer and the folding panels ----
  function setDrawer(open) { $('drawer').hidden = !open; $('gear').setAttribute('aria-expanded', String(open)); }
  $('gear').addEventListener('click', function () { setDrawer($('drawer').hidden); });
  $('closeDrawer').addEventListener('click', function () { setDrawer(false); });

  function setPanel(sec, open) {
    var head = sec.querySelector('.panelHead');
    sec.dataset.collapsed = String(!open);
    head.setAttribute('aria-expanded', String(open));
    head.querySelector('.mark').textContent = open ? '▾' : '▸';
  }
  // One listener for every panel, including those drawn later. data-open="false" starts closed.
  document.addEventListener('click', function (e) {
    var head = e.target.closest && e.target.closest('.panelHead');
    if (!head) return;
    var sec = head.parentElement;
    setPanel(sec, sec.dataset.collapsed === 'true');
    sec.dispatchEvent(new CustomEvent('panel'));
  });
  document.querySelectorAll('.panel').forEach(function (sec) { setPanel(sec, sec.dataset.open !== 'false'); });

  var WTC = root.WTC = Object.assign(root.WTC || {}, {
    KEY: KEY, $: $, state: state, refill: refill, saveLocal: saveLocal, persist: persist, touch: touch, find: find, log: log,
    write: write, nowIso: nowIso, todayIso: todayIso, reportError: reportError, renderErrors: errorLog.redraw,
    loadJson: loadJson, on: on, emit: emit, showTab: showTab, isShown: isShown, setDrawer: setDrawer, setPanel: setPanel,
    startHash: (location.hash || '').replace('#', '')   // #recipes or #recipes:<id> opens the recipe book
  });
})(window);
