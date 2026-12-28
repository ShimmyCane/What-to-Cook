/* What to Make — Remember: things to do (a return), things good to know (a size) and lessons learned.
 * Each is a row of wtc_notes whose page is 'remember:<kind>': the first line is the title, the rest the detail.
 * Done means done for a to-do, and no longer true for the other two. Nothing is deleted. */
(function (root) {
  'use strict';
  var WTC = root.WTC, U = root.WTCUtil, $ = WTC.$, el = U.el, button = U.button;
  var PREFIX = 'remember:';
  var GROUPS = [
    { kind: 'todo', list: 'remTodo', empty: 'Nothing to do.', act: '✓ Done' },
    { kind: 'fact', list: 'remFact', empty: 'Nothing noted yet.', act: 'Out of date' },
    { kind: 'lesson', list: 'remLesson', empty: 'No lessons yet.', act: 'Out of date' }
  ];
  var notes = WTC.state.notes;

  function setStatus(n, status) {
    n.status = status;
    n.dirty = true;
    WTC.persist();
    render();
  }
  function row(n, group) {
    var done = n.status === 'done', lines = String(n.text).split('\n'), li = el('li', 'slot'), txt = el('div', 'grow');
    txt.appendChild(el('div', 'sname' + (done ? ' got' : ''), lines[0]));
    if (lines.length > 1) txt.appendChild(el('div', 'meta rem-detail', lines.slice(1).join('\n')));
    txt.appendChild(el('div', 'meta', 'noted ' + new Date(n.at).toLocaleDateString()));
    li.appendChild(txt);
    var b = button('tiny', done ? '↩ Undo' : group.act, function () { setStatus(n, done ? 'open' : 'done'); });
    b.setAttribute('aria-label', (done ? 'Undo: ' : group.act.replace('✓ ', '') + ': ') + lines[0]);
    li.appendChild(b);
    return li;
  }
  function render() {
    if (!WTC.isShown('remember')) return;
    var past = $('remPast');
    past.textContent = '';
    GROUPS.forEach(function (g) {
      var ul = $(g.list), open = 0;
      ul.textContent = '';
      notes.filter(function (n) { return n.where === PREFIX + g.kind; }).reverse().forEach(function (n) {
        if (n.status === 'done') { past.appendChild(row(n, g)); return; }
        ul.appendChild(row(n, g));
        open++;
      });
      if (!open) ul.appendChild(el('li', 'hint', g.empty));
    });
    $('remPastBox').hidden = !past.firstChild;
  }

  $('remAdd').addEventListener('submit', function (e) {
    e.preventDefault();
    var title = $('remTitle').value.trim(), detail = $('remDetail').value.trim();
    if (!title) return;
    notes.push({ id: U.newUuid(), at: WTC.nowIso(), status: 'open', text: (title + (detail ? '\n' + detail : '')).slice(0, 2000),
      where: PREFIX + $('remKind').value, version: WTC.content.VERSION, synced: false });
    $('remTitle').value = '';
    $('remDetail').value = '';
    WTC.persist();
    render();
  });
  WTC.on('tab:remember', render);
  WTC.on('notes', render);
})(window);
