/* What to Cook — start-up. The screens live in their own files; this one starts them. */
(function (root) {
  'use strict';
  var WTC = root.WTC, DB = root.WTCDb;

  root.addEventListener('error', function (e) { WTC.reportError('Page error: ' + e.message); });
  root.addEventListener('unhandledrejection', function (e) {
    WTC.reportError('Unexpected: ' + String((e.reason && e.reason.message) || e.reason).slice(0, 160));
  });

  WTC.emit('start');
  WTC.emit('pantry');
  WTC.renderErrors();
  WTC.sync.setStatus();
  if (DB.session()) {
    WTC.sync.start().catch(function (e) {
      WTC.sync.setStatus('offline, this device');
      WTC.reportError(DB.explain(e));
    });
  }
})(window);
