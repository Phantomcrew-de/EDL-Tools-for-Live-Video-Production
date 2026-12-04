/*!
 * EDL Tool Suite – UI runtime shared by all pages
 * DOM builder (no innerHTML with data), i18n, storage, dialogs, toasts,
 * downloads (web / Electron / Android), suite messaging, file input helpers.
 * License: GPL-3.0
 */
(function (global) {
  'use strict';

  const doc = global.document;

  /* ------------------------------------------------------------------ */
  /* DOM                                                                 */
  /* ------------------------------------------------------------------ */
  const $ = (sel, root = doc) => root.querySelector(sel);
  const $$ = (sel, root = doc) => Array.from(root.querySelectorAll(sel));

  /**
   * h('button.btn.btn--sm', { type: 'button', onclick: fn, dataset: {id: 1} }, 'Label')
   * Text children are always inserted as text nodes → no HTML injection possible.
   */
  function h(spec, props, ...children) {
    const [tagPart, ...classes] = String(spec).split('.');
    const [tag, id] = tagPart.split('#');
    const node = doc.createElement(tag || 'div');
    if (id) node.id = id;
    if (classes.length) node.className = classes.join(' ');
    if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
      children.unshift(props); props = null;
    }
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className += (node.className ? ' ' : '') + v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sk.startsWith('--')) node.style.setProperty(sk, sv); else node.style[sk] = sv;
        }
      }
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'text') node.textContent = v;
      else if (k in node && typeof v !== 'string') node[k] = v;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    appendAll(node, children);
    return node;
  }
  function appendAll(node, children) {
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      node.appendChild(c instanceof Node ? c : doc.createTextNode(String(c)));
    }
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); return node; }

  /* ------------------------------------------------------------------ */
  /* Platform                                                            */
  /* ------------------------------------------------------------------ */
  const Platform = {
    get kind() {
      if (global.edlNative && global.edlNative.platform === 'electron') return 'electron';
      try {
        const top = global.top && global.top !== global ? global.top : global;
        if (top.edlNative && top.edlNative.platform === 'electron') return 'electron';
      } catch (_) { /* cross-origin parent */ }
      const cap = global.Capacitor || (global.parent && safeGet(() => global.parent.Capacitor));
      if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) return 'android';
      return 'web';
    },
    get isNative() { return this.kind !== 'web'; },
    get isEmbedded() { return global.parent && global.parent !== global; }
  };
  function safeGet(fn) { try { return fn(); } catch (_) { return undefined; } }
  if (doc && doc.documentElement) doc.documentElement.dataset.platform = Platform.kind;

  /* ------------------------------------------------------------------ */
  /* Storage (namespaced, quota-safe)                                    */
  /* ------------------------------------------------------------------ */
  const NS = 'edl.';
  const store = {
    get(key, fallback = null) {
      try {
        const raw = global.localStorage.getItem(NS + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (_) { return fallback; }
    },
    set(key, value) {
      try { global.localStorage.setItem(NS + key, JSON.stringify(value)); return true; }
      catch (e) { toast(t('err.storage'), 'error'); return false; }
    },
    remove(key) { try { global.localStorage.removeItem(NS + key); } catch (_) { /* ignore */ } },
    keys(prefix = '') {
      try {
        return Object.keys(global.localStorage).filter((k) => k.startsWith(NS + prefix)).map((k) => k.slice(NS.length));
      } catch (_) { return []; }
    },
    /** Removes every key written by the suite (incl. legacy keys of old versions). */
    wipe() {
      const legacy = /^(edlProject_|edlCustom|edl-comments-|last(Atem|Resolve|Color)Lang|emojiMode|visitCount|newsletterModal)/;
      try {
        for (const k of Object.keys(global.localStorage)) if (k.startsWith(NS) || legacy.test(k)) global.localStorage.removeItem(k);
        global.sessionStorage && global.sessionStorage.clear();
      } catch (_) { /* ignore */ }
    }
  };

  /* ------------------------------------------------------------------ */
  /* i18n                                                                */
  /* ------------------------------------------------------------------ */
  const COMMON = {
    de: {
      'lang.name': 'Deutsch',
      'common.download': 'Herunterladen',
      'common.cancel': 'Abbrechen',
      'common.ok': 'OK',
      'common.save': 'Speichern',
      'common.delete': 'Löschen',
      'common.close': 'Schließen',
      'common.copy': 'Kopieren',
      'common.copied': 'Kopiert ✓',
      'common.yes': 'Ja',
      'common.no': 'Nein',
      'tool.live': 'EDL Live',
      'tool.player': 'EDL Player',
      'tool.editor': 'EDL Editor',
      'tool.convert': 'Konverter',
      'tool.ltc': 'LTC',
      'tool.help': 'Hilfe',
      'err.storage': 'Speichern im Browser nicht möglich (Speicher voll oder privater Modus).',
      'err.fileTooBig': 'Datei ist zu groß (max. {max} MB).',
      'err.fileRead': 'Datei konnte nicht gelesen werden.',
      'err.download': 'Download fehlgeschlagen.',
      'saved.android': 'Gespeichert – bitte Ziel wählen.',
      'foot.privacy': 'Datenschutz',
      'foot.apps': 'Apps'
    },
    en: {
      'lang.name': 'English',
      'common.download': 'Download',
      'common.cancel': 'Cancel',
      'common.ok': 'OK',
      'common.save': 'Save',
      'common.delete': 'Delete',
      'common.close': 'Close',
      'common.copy': 'Copy',
      'common.copied': 'Copied ✓',
      'common.yes': 'Yes',
      'common.no': 'No',
      'tool.live': 'EDL Live',
      'tool.player': 'EDL Player',
      'tool.editor': 'EDL Editor',
      'tool.convert': 'Converter',
      'tool.ltc': 'LTC',
      'tool.help': 'Help',
      'err.storage': 'Could not save in this browser (storage full or private mode).',
      'err.fileTooBig': 'File is too large (max. {max} MB).',
      'err.fileRead': 'Could not read the file.',
      'err.download': 'Download failed.',
      'saved.android': 'Saved – please choose a destination.',
      'foot.privacy': 'Privacy',
      'foot.apps': 'Apps'
    }
  };
  const LANGS = ['de', 'en'];
  let dict = { de: { ...COMMON.de }, en: { ...COMMON.en } };
  let lang = detectLang();
  const langListeners = new Set();

  function detectLang() {
    const urlLang = safeGet(() => new URLSearchParams(global.location.search).get('lang'));
    if (LANGS.includes(urlLang)) return urlLang;
    const saved = store.get('lang');
    if (LANGS.includes(saved)) return saved;
    const nav = String((global.navigator && (global.navigator.language || '')) || 'de').slice(0, 2).toLowerCase();
    return LANGS.includes(nav) ? nav : 'en';
  }
  function t(key, vars) {
    let s = (dict[lang] && dict[lang][key]) ?? (dict.en[key] ?? key);
    if (typeof s === 'function') return s(vars || {});
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  }
  function addStrings(more) {
    for (const l of LANGS) dict[l] = { ...dict[l], ...(more[l] || {}) };
    applyI18n();
  }
  function applyI18n(root = doc) {
    if (!root) return;
    doc.documentElement.lang = lang;
    for (const el of $$('[data-i18n]', root)) el.textContent = t(el.dataset.i18n);
    for (const el of $$('[data-i18n-placeholder]', root)) el.placeholder = t(el.dataset.i18nPlaceholder);
    for (const el of $$('[data-i18n-title]', root)) el.title = t(el.dataset.i18nTitle);
    for (const el of $$('[data-i18n-aria]', root)) el.setAttribute('aria-label', t(el.dataset.i18nAria));
    for (const el of $$('[data-lang-only]', root)) el.hidden = el.dataset.langOnly !== lang;
    for (const el of $$('[data-set-lang]', root)) el.setAttribute('aria-pressed', String(el.dataset.setLang === lang));
  }
  function setLang(next, { persist = true } = {}) {
    if (!LANGS.includes(next) || next === lang) { applyI18n(); return; }
    lang = next;
    if (persist) store.set('lang', lang);
    applyI18n();
    langListeners.forEach((fn) => { try { fn(lang); } catch (e) { console.error(e); } });
  }
  const getLang = () => lang;
  const onLang = (fn) => { langListeners.add(fn); return () => langListeners.delete(fn); };

  // keep all open tools (iframes, tabs) in sync
  global.addEventListener && global.addEventListener('storage', (e) => {
    if (e.key === NS + 'lang' && e.newValue) {
      try { const v = JSON.parse(e.newValue); if (LANGS.includes(v) && v !== lang) setLang(v, { persist: false }); } catch (_) { /* ignore */ }
    }
  });

  /* ------------------------------------------------------------------ */
  /* Toasts & dialogs (Electron has no window.prompt → own dialogs)      */
  /* ------------------------------------------------------------------ */
  let toastHost = null;
  function toast(message, type = 'info', ms = 2800) {
    if (!doc || !doc.body) return;
    if (!toastHost) { toastHost = h('div.toast-host', { role: 'status', 'aria-live': 'polite' }); doc.body.appendChild(toastHost); }
    const node = h(`div.toast.toast--${type}`, String(message));
    toastHost.appendChild(node);
    setTimeout(() => { node.classList.add('is-leaving'); setTimeout(() => node.remove(), 220); }, ms);
  }

  function dialog({ title, text, input = null, okLabel, cancelLabel, danger = false }) {
    return new Promise((resolve) => {
      const field = input ? h('input.input', {
        type: 'text', value: input.value || '', placeholder: input.placeholder || '',
        maxlength: input.maxLength || 500, autocomplete: 'off', 'aria-label': title
      }) : null;
      const ok = h(`button.btn.${danger ? 'btn--danger' : 'btn--primary'}`, { type: 'submit', value: 'ok' }, okLabel || t('common.ok'));
      const cancel = h('button.btn.btn--ghost', { type: 'button' }, cancelLabel || t('common.cancel'));
      const form = h('form', { method: 'dialog' },
        h('div.dialog-body',
          h('h2.dialog-title', title || ''),
          text ? h('p.dialog-text', text) : null,
          field),
        h('div.dialog-actions', cancel, ok));
      const dlg = h('dialog.dialog', form);
      let result = null;
      cancel.addEventListener('click', () => dlg.close());
      form.addEventListener('submit', (e) => { e.preventDefault(); result = field ? field.value : true; dlg.close(); });
      dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
      doc.body.appendChild(dlg);
      dlg.showModal();
      (field || ok).focus();
      if (field) field.select();
    });
  }
  const ask = (title, opts = {}) => dialog({ title, text: opts.text, input: { value: opts.value, placeholder: opts.placeholder, maxLength: opts.maxLength } });
  const confirmDialog = (title, opts = {}) => dialog({ title, text: opts.text, okLabel: opts.okLabel, danger: !!opts.danger }).then((r) => r === true);

  /* ------------------------------------------------------------------ */
  /* Popover colour palette                                              */
  /* ------------------------------------------------------------------ */
  let openPalette = null;
  function closePalette() { if (openPalette) { openPalette.remove(); openPalette = null; } }
  function colorPalette(anchor, current, onPick) {
    closePalette();
    const E = global.EDL;
    const pal = h('div.palette', { role: 'listbox', 'aria-label': 'Marker colour' },
      E.COLORS.map(([name, hex]) => h('button.swatch', {
        type: 'button', title: E.colorLabel(name), 'aria-label': E.colorLabel(name),
        'aria-pressed': String(name === current), style: { background: hex },
        onclick: (ev) => { ev.stopPropagation(); closePalette(); onPick(name); }
      })));
    doc.body.appendChild(pal);
    const r = anchor.getBoundingClientRect();
    const pw = pal.offsetWidth; const ph = pal.offsetHeight;
    let left = Math.min(r.left, global.innerWidth - pw - 8);
    let top = r.bottom + 6;
    if (top + ph > global.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pal.style.left = Math.max(8, left) + 'px';
    pal.style.top = top + 'px';
    openPalette = pal;
    const focusBtn = pal.querySelector('[aria-pressed="true"]') || pal.querySelector('button');
    focusBtn && focusBtn.focus();
  }
  doc && doc.addEventListener('pointerdown', (e) => { if (openPalette && !openPalette.contains(e.target)) closePalette(); }, true);
  doc && doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePalette(); });

  function swatchButton(color, onChange, label = 'Marker colour') {
    const E = global.EDL;
    const btn = h('button.swatch', { type: 'button', title: E.colorLabel(color), 'aria-label': label, style: { background: E.colorHex(color) } });
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      colorPalette(btn, btn.dataset.color || color, (name) => {
        btn.dataset.color = name; btn.style.background = E.colorHex(name); btn.title = E.colorLabel(name);
        onChange(name);
      });
    });
    btn.dataset.color = color;
    return btn;
  }

  /* ------------------------------------------------------------------ */
  /* Files                                                               */
  /* ------------------------------------------------------------------ */
  const MAX_TEXT_FILE = 10 * 1024 * 1024; // 10 MB – EDLs are tiny; protects against accidental huge files

  function readTextFile(file, maxBytes = MAX_TEXT_FILE) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('no file'));
      if (file.size > maxBytes) {
        toast(t('err.fileTooBig', { max: Math.round(maxBytes / 1048576) }), 'error');
        return reject(new Error('too big'));
      }
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => { toast(t('err.fileRead'), 'error'); reject(r.error); };
      r.readAsText(file, 'utf-8');
    });
  }

  /** Makes an element a click/drag-and-drop file target. */
  function fileTarget(zone, input, onFiles) {
    const open = () => input.click();
    zone.addEventListener('click', open);
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault(); zone.classList.remove('is-over');
      if (e.dataTransfer && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
    });
    input.addEventListener('change', () => { if (input.files.length) onFiles(Array.from(input.files)); input.value = ''; });
  }

  /**
   * Saves text/binary data as a file.
   * Web/Electron: Blob + <a download> (Electron shows its native save dialog).
   * Android (Capacitor): writes to cache via Filesystem plugin and opens the share sheet.
   */
  async function download(data, filename, mime = 'text/plain;charset=utf-8') {
    const name = String(filename || 'export.txt');
    try {
      if (Platform.kind === 'android') return await androidSave(data, name, mime);
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: name, rel: 'noopener', style: { display: 'none' } });
      doc.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
      return true;
    } catch (e) {
      console.error(e);
      toast(t('err.download'), 'error');
      return false;
    }
  }
  async function androidSave(data, name, mime) {
    const cap = global.Capacitor || global.parent.Capacitor;
    const plugin = (n) => (cap.Plugins && cap.Plugins[n]) || (cap.registerPlugin ? cap.registerPlugin(n) : null);
    const Filesystem = plugin('Filesystem');
    const Share = plugin('Share');
    if (!Filesystem) throw new Error('Filesystem plugin missing');
    let payload; let encoding;
    if (typeof data === 'string') { payload = data; encoding = 'utf8'; }
    else {
      const buf = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      payload = btoa(bin);
    }
    const res = await Filesystem.writeFile({ path: name, data: payload, directory: 'CACHE', encoding, recursive: true });
    if (Share) await Share.share({ title: name, files: [res.uri], dialogTitle: name });
    else toast(t('saved.android'), 'ok');
    return true;
  }

  async function copyText(text) {
    try {
      if (global.navigator.clipboard && global.isSecureContext) { await global.navigator.clipboard.writeText(text); return true; }
    } catch (_) { /* fall through */ }
    const ta = h('textarea', { style: { position: 'fixed', top: '-1000px', opacity: '0' } });
    ta.value = text; doc.body.appendChild(ta); ta.select();
    let ok = false; try { ok = doc.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  }

  /* ------------------------------------------------------------------ */
  /* Suite messaging (tool ⇄ shell), origin-checked                       */
  /* ------------------------------------------------------------------ */
  const targetOrigin = () => (global.location.origin && global.location.origin !== 'null' ? global.location.origin : '*');
  const trustedOrigin = (ev) =>
    ev.origin === global.location.origin || (global.location.origin === 'null' && ev.origin === 'null');

  /**
   * Shared workspace ("Arbeitsdatei"): one marker document that every tool of the shell
   * shows and edits. Tools publish their changes, the shell keeps the document, persists it
   * locally and pushes every change to all other tools. Structured data (no EDL text) is
   * exchanged and always re-validated on both ends.
   */
  const MAX_MARKERS = 20000;
  const tok = (v, re, max) => { const s = String(v ?? ''); return re.test(s) ? s.slice(0, max) : undefined; };
  function sanitizeDoc(d) {
    const E = global.EDL;
    if (!d || typeof d !== 'object' || !Array.isArray(d.markers)) return null;
    const fps = E.parseFps(d.fps, 25);
    const dropFrame = !!d.dropFrame && E.canDropFrame(fps);
    const markers = [];
    for (const m of d.markers.slice(0, MAX_MARKERS)) {
      if (!m || typeof m !== 'object') continue;
      const tc = E.normalizeTC(m.tc, fps, dropFrame);
      if (!tc) continue;
      const opt = (k) => (m[k] ? E.normalizeTC(m[k], fps, dropFrame) || undefined : undefined);
      markers.push({
        id: tok(m.id, /^[A-Za-z0-9_-]{1,40}$/, 40) || 'm' + Math.random().toString(36).slice(2, 10),
        tc, name: E.cleanMarkerText(m.name), color: E.isColor(m.color) ? m.color : E.DEFAULT_COLOR,
        duration: Math.max(1, Math.min(1e6, Math.floor(Number(m.duration) || 1))),
        recOut: opt('recOut'), srcIn: opt('srcIn'), srcOut: opt('srcOut'),
        reel: tok(m.reel, /^[^\s|]{1,32}$/, 32), track: tok(m.track, /^[^\s|]{1,8}$/, 8), trans: tok(m.trans, /^[^\s|]{1,8}$/, 8),
        notes: Array.isArray(m.notes) ? m.notes.filter((n) => typeof n === 'string' && /^\s*\*/.test(n)).slice(0, 20).map((n) => n.replace(/[\r\n]+/g, ' ').slice(0, 300)) : []
      });
    }
    const name = E.cleanTitle(d.name) || 'EDL';
    return {
      name: /\.edl$/i.test(name) ? name : name + '.edl',
      title: E.cleanTitle(d.title) || name.replace(/\.edl$/i, ''),
      fps, dropFrame, markers,
      liveProject: d.liveProject ? E.cleanTitle(d.liveProject) : undefined,
      from: tok(d.from, /^[a-z]{1,12}$/, 12),
      updated: Number(d.updated) || Date.now(),
      rev: Number(d.rev) || 0
    };
  }
  function docToEdl(d) {
    return global.EDL.buildEDL({ title: d.title, markers: d.markers, fps: d.fps, dropFrame: d.dropFrame });
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  const Suite = {
    /** true when running inside the app shell (tabs) */
    get embedded() { return Platform.isEmbedded && safeGet(() => global.parent.document && true) === true; },
    /** Current workspace as last received from the shell (or null). */
    doc: null,
    /** Publishes this tool's current document as the workspace. */
    publish(docLike) {
      if (!this.embedded) return false;
      const d = sanitizeDoc(docLike);
      if (!d) return false;
      this.doc = d;
      global.parent.postMessage({ type: 'ws:publish', doc: d }, targetOrigin());
      return true;
    },
    /** Loads the current file into another tool and switches there (same as "Continue in"). */
    continueIn(tool) { if (this.embedded) global.parent.postMessage({ type: 'ws:continue', tool }, targetOrigin()); },
    /** Switches the shell to another tool (optional URL params for that tool). */
    open(tool, params = '') { if (this.embedded) global.parent.postMessage({ type: 'edl:open', tool, params: String(params) }, targetOrigin()); },
    /** handler(doc|null, { initial }) is called whenever another tool changed the workspace. */
    onWorkspace(handler) {
      global.addEventListener('message', (ev) => {
        if (!trustedOrigin(ev) || ev.source !== global.parent) return;
        const m = ev.data;
        if (!m || m.type !== 'ws:sync') return;
        const d = m.doc ? sanitizeDoc(m.doc) : null;
        if (m.doc && !d) return;
        this.doc = d;
        try { handler(d, { initial: !!m.initial }); } catch (e) { console.error(e); }
      });
      if (this.embedded) global.parent.postMessage({ type: 'edl:ready' }, targetOrigin());
    },
    sanitizeDoc, docToEdl, newId, trustedOrigin, targetOrigin
  };

  /* ------------------------------------------------------------------ */
  /* Misc                                                                */
  /* ------------------------------------------------------------------ */
  const isTyping = (e) => {
    const el = e.target;
    return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  };
  function debounce(fn, ms = 200) {
    let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); };
  }
  function fillSelect(select, options, value) {
    clear(select);
    for (const o of options) {
      const opt = typeof o === 'object' ? o : { value: o, label: String(o) };
      select.appendChild(h('option', { value: String(opt.value) }, opt.label));
    }
    if (value != null) select.value = String(value);
  }
  function fpsOptions() {
    return global.EDL.FPS_OPTIONS.map((f) => ({ value: f, label: `${f} fps` }));
  }

  /** Tools inside the shell get a compact layout (shell provides branding & language). */
  if (Platform.isEmbedded && doc) doc.documentElement.classList.add('is-embedded');

  /** Wires [data-set-lang] buttons on standalone pages. */
  function bindLangButtons(root = doc) {
    for (const b of $$('[data-set-lang]', root)) b.addEventListener('click', () => setLang(b.dataset.setLang));
  }

  global.UI = Object.freeze({
    VERSION: '1.0.6',
    $, $$, h, clear, appendAll,
    Platform, store, t, addStrings, applyI18n, setLang, getLang, onLang, bindLangButtons,
    toast, ask, confirm: confirmDialog, colorPalette, closePalette, swatchButton,
    readTextFile, fileTarget, download, copyText,
    Suite, isTyping, debounce, fillSelect, fpsOptions
  });
})(window);
