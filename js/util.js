/* What to Make — small shared helpers for every page: device storage, ids, the error log, elements. */
(function (root) {
  'use strict';

  // ---- device storage: a blocked or full storage never stops the page ----
  function read(key, fallback, onError) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { if (onError) onError('Could not read ' + key + ': ' + e.message); return fallback; }
  }
  function readList(key, onError) { var v = read(key, [], onError); return Array.isArray(v) ? v : []; }
  function write(key, value, onError) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { if (onError) onError('Could not save (storage full or blocked): ' + e.message); return false; }
  }

  // ---- ids: database ids, so a row keeps one id on the device and on the server ----
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function isUuid(s) { return UUID.test(String(s || '')); }
  function newUuid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }

  // ---- error log: keeps the last messages; render(lines) draws them, oldest first ----
  function createErrors(render, max) {
    var lines = [], cap = max || 30;
    function redraw() { render(lines.slice()); }
    function report(msg) {
      lines.push(new Date().toLocaleTimeString() + ' · ' + msg);
      if (lines.length > cap) lines.splice(0, lines.length - cap);
      redraw();
    }
    return { report: report, redraw: redraw };
  }

  // ---- elements ----
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  root.WTCStore = { read: read, readList: readList, write: write };
  root.WTCUtil = { isUuid: isUuid, newUuid: newUuid, el: el, button: button };
  root.WTCErrors = { create: createErrors };
})(window);
