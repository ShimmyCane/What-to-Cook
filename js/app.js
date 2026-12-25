/* What to Make — start-up. The screens live in their own files; this one starts them. */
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
  function offline(e) {
    WTC.sync.setStatus('offline, this device');
    WTC.reportError(DB.explain(e));
  }
  if (DB.session()) WTC.sync.start().catch(offline);
  // The status at the top opens the sign-in box.
  WTC.$('statusPill').addEventListener('click', function () {
    if (WTC.$('drawer').hidden) WTC.$('gear').click();
    var email = WTC.$('dbEmail');
    if (!DB.session()) { email.value = email.value || DB.lapsed() || ''; email.scrollIntoView(); }
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) WTC.sync.refresh().catch(offline);
  });
})(window);
