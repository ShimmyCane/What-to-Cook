/* What to Make — settings: members, the page links, version log, transcript archive, notes, to-do, and the family database sign-in. */
(function (root) {
  'use strict';
  var WTC = root.WTC, DB = root.WTCDb, U = root.WTCUtil, $ = WTC.$, el = U.el, KEY = WTC.KEY, content = WTC.content;
  var members = WTC.state.members, transcripts = WTC.state.transcripts, notes = WTC.state.notes, Store = root.WTCStore;

  function fill(id, rows, draw) {
    var ul = $(id);
    ul.textContent = '';
    rows.forEach(function (r) {
      var li = el('li'), inside = draw(r);
      if (typeof inside === 'string') li.textContent = inside; else li.appendChild(inside);
      ul.appendChild(li);
    });
  }

  // ---- members ----
  function renderMembers() {
    var sel = $('member'), keep = sel.value;
    sel.textContent = '';
    members.forEach(function (m) { var o = el('option', '', m); o.value = m; sel.appendChild(o); });
    if (members.indexOf(keep) === -1) keep = Store.read(KEY.member, '');   // who used this device last
    if (members.indexOf(keep) !== -1) sel.value = keep;
    $('whoRow').hidden = members.length < 2;
    $('memberList').value = members.join('\n');
  }
  $('member').addEventListener('change', function () { WTC.write(KEY.member, $('member').value); });
  $('saveMembers').addEventListener('click', function () {
    var list = $('memberList').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    WTC.refill(members, list.length ? list : ['Me']);
    WTC.write(KEY.members, members);
    renderMembers();
  });

  // ---- lists ----
  function renderPages() {
    fill('pageLinks', content.PAGES, function (p) {
      if (p.tab) return U.button('tiny', p.label, function () { WTC.showTab(p.tab); WTC.setDrawer(false); });
      if (!p.href) return p.label + ' · planned (' + p.planned + ')';
      var a = el('a', 'tiny', p.label); a.href = p.href;
      return a;
    });
  }
  function renderArchive() {
    if (!transcripts.length) { fill('archiveList', ['No transcripts yet.'], String); return; }
    fill('archiveList', transcripts.slice().reverse(), function (t) {
      var d = el('details');
      d.appendChild(el('summary', '', new Date(t.at).toLocaleString() + ' · ' + (t.method === 'apple_memo' ? 'Apple Voice Memo' : t.method) +
        ' · ' + (t.added || 0) + ' new, ' + (t.updated || 0) + ' updated'));
      d.appendChild(el('pre', '', t.text));
      return d;
    });
  }
  function renderNotes() {
    fill('noteList', notes.filter(function (n) { return String(n.where).indexOf('remember:') !== 0; }).reverse(), function (n) {
      return (n.status === 'done' ? '🔒✅ ' : '') + new Date(n.at).toLocaleString() + ' · ' + n.where + ' · v' + n.version + '\n' + n.text;
    });
  }
  $('noteSave').addEventListener('click', function () {
    var text = $('noteText').value.trim();
    if (!text) return;
    notes.push({ id: U.newUuid(), at: WTC.nowIso(), status: 'open', text: text, where: WTC.currentTab || 'page', version: content.VERSION, synced: false });
    $('noteText').value = '';
    renderNotes();
    WTC.persist();   // sent to wtc_notes when signed in; otherwise it waits on this device
  });
  // ---- changes that crossed: what the side that lost had said ----
  var FIELDS = { name: 'name', quantity: 'amount', unit: 'unit', status: 'state', expires_on: 'use by', notes: 'notes', kind: 'kind',
    storage_id: 'place', shelf: 'shelf', stored_location: 'kind of place', keep_quantity: 'keep on hand', full_quantity: 'a full one holds',
    daily_rate: 'eats per day', size_label: 'size', shape: 'picture', fav: 'favourite', tracking: 'tracking', category: 'category',
    decay_curve: 'how it goes off', shelves: 'shelves', ticked: 'ticked', removed: 'removed' };
  var STATES = { in_stock: 'in stock', eaten: 'finished', used_up: 'used up', tossed: 'tossed' };
  function said(key, v) {
    if (v == null || v === '') return 'blank';
    if (key === 'storage_id') { var p = WTC.state.storage.filter(function (x) { return x.id === v; })[0]; return p ? p.name : 'another place'; }
    if (key === 'shelf') return (+v + 1) + ' from the top';
    if (key === 'status') return STATES[v] || v;
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    return String(v);
  }
  function renderClashes() {
    var list = Store.readList(KEY.clashes);
    $('clashCount').textContent = String(list.length);
    $('clashClear').hidden = !list.length;
    fill('clashList', list, function (c) {
      var lost = c.lost || {};
      var parts = Object.keys(lost).filter(function (k) { return FIELDS[k]; }).map(function (k) { return FIELDS[k] + ' ' + said(k, lost[k]); });
      return (c.name || 'A line') + ' · ' + new Date(c.at).toLocaleString() + '. ' +
        (c.winner === 'device' ? 'Kept this device’s change. The database had: ' : 'Kept the database’s change. This device had: ') +
        (parts.join(', ') || 'only small details') + '.';
    });
    if (!list.length) fill('clashList', ['Nothing has crossed.'], String);
  }
  $('clashClear').addEventListener('click', function () { WTC.write(KEY.clashes, []); renderClashes(); });

  $('showErrors').checked = root.WTCStore.read(KEY.errors, false) === true;
  $('showErrors').addEventListener('change', function (e) { WTC.write(KEY.errors, e.target.checked); WTC.renderErrors(); });

  // ---- family database ----
  $('signIn').addEventListener('click', function () {
    var email = $('dbEmail').value.trim(), password = $('dbPassword').value;
    if (!email || !password) { $('dbStatus').textContent = 'Enter the family email and password.'; return; }
    $('dbStatus').textContent = 'Signing in…';
    DB.signIn(email, password).then(function () {
      $('dbPassword').value = '';
      $('dbStatus').textContent = 'Signed in. Syncing…';
      return WTC.sync.start();
    }).then(function () {
      $('dbStatus').textContent = 'Signed in.';
    }, function (e) {
      $('dbStatus').textContent = 'Sign-in failed. ' + DB.explain(e);
      WTC.reportError('Sign-in: ' + DB.explain(e));
    });
  });
  $('signOut').addEventListener('click', function () {
    DB.signOut();
    $('dbStatus').textContent = 'Signed out. This device keeps its own copy.';
    WTC.sync.setStatus();
  });
  $('dbCheck').addEventListener('click', function () {
    var out = $('dbResult');
    if (!DB.session()) { out.textContent = 'Not signed in. Sign in first; until then this device keeps its own copy.'; return; }
    out.textContent = 'Checking…';
    Promise.all(root.WTC_CONFIG.tables.map(function (t) {
      return DB.count(t).then(function (n) { return t + ': ok, ' + n + ' rows'; },
        function (e) { return t + ': ' + DB.explain(e); });
    })).then(function (lines) { out.textContent = lines.join('\n'); });
  });

  WTC.on('notes', renderNotes);
  WTC.on('archive', renderArchive);
  WTC.on('clashes', renderClashes);
  WTC.on('start', function () {
    renderMembers();
    renderPages();
    renderArchive();
    renderNotes();
    renderClashes();
    fill('versionList', content.VERSIONS, function (v) { return 'v' + v.v + ' · ' + v.date + '\n' + v.text; });
    fill('todoList', content.TODO, function (t) { return (t.done ? '✅ ' : '⬜ ') + t.text; });
  });
})(window);
