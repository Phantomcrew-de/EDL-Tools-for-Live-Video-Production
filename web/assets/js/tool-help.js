/* Help page: language blocks + "delete all local data" (DSGVO Art. 17 self-service) */
(function () {
  'use strict';
  const { $, t, store, toast, confirm, Platform } = UI;
  UI.addStrings({
    de: { 'help.confirmWipe': 'Alle lokal gespeicherten Projekte, Marker, Presets, Einstellungen und Einwilligungen löschen?', 'help.wiped': 'Alle lokalen Daten wurden gelöscht.' },
    en: { 'help.confirmWipe': 'Delete all locally stored projects, markers, presets, settings and consents?', 'help.wiped': 'All local data has been deleted.' }
  });
  async function wipe() {
    if (!(await confirm(t('help.confirmWipe'), { danger: true, okLabel: t('common.delete') }))) return;
    store.wipe();
    try {
      if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    } catch (_) { /* ignore */ }
    const native = window.edlNative || (window.parent && window.parent.edlNative);
    if (native && typeof native.clearData === 'function') await native.clearData();
    toast(t('help.wiped'), 'ok');
  }
  $('#wipe-de').addEventListener('click', wipe);
  $('#wipe-en').addEventListener('click', wipe);
  $('#version').textContent = `EDL Tool Suite ${UI.VERSION} · ${Platform.kind}`;
  UI.bindLangButtons();
  UI.applyI18n();
})();
