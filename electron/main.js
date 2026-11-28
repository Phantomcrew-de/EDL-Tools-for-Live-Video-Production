/*!
 * EDL Tool Suite – Electron main process
 * Hardened according to the Electron security checklist:
 *  - custom privileged protocol (app://suite) instead of file://, path-traversal safe
 *  - sandbox + contextIsolation, no nodeIntegration, no webview, no remote content in the app frame
 *  - navigation & window.open locked, external links only https to an allow-list → system browser
 *  - permission handler: only audio input (LTC reader), clipboard write and fullscreen
 *  - strict CSP + security headers on every response, fuses flipped at package time
 *  - no telemetry, no auto-update, no network access except YouTube after user consent
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell, systemPreferences } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app';
const HOST = 'suite';
const ORIGIN = `${SCHEME}://${HOST}`;
const WEB_ROOT = path.join(__dirname, '..', 'web');
const IS_DEV = !app.isPackaged && process.env.EDL_DEV === '1';
const PUBLIC_SITE = 'https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/';

// External links that may be opened in the user's default browser
const EXTERNAL_ALLOW = new Set([
  'github.com', 'phantomcrew.de', 'www.phantomcrew.de', 'phantomcrew-de.github.io',
  'www.buymeacoffee.com', 'buymeacoffee.com', 'seu2.cleverreach.com',
  'policies.google.com', 'docs.github.com', 'www.youtube.com', 'youtu.be', 'www.blackmagicdesign.com'
]);

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "media-src 'self' blob: mediastream:",
  "connect-src 'self'",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'self'"
].join('; ');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8'
};

/* ------------------------------------------------------------------ */
/* Must run before "ready"                                              */
/* ------------------------------------------------------------------ */
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true }
}]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
}
if (process.platform === 'win32') app.setAppUserModelId('de.phantomcrew.edlsuite');

/* ------------------------------------------------------------------ */
/* Protocol handler: app://suite/<path> → files inside the asar         */
/* ------------------------------------------------------------------ */
async function handleRequest(request) {
  let url;
  try { url = new URL(request.url); } catch { return new Response('Bad request', { status: 400 }); }
  if (url.host !== HOST || request.method !== 'GET') return new Response('Forbidden', { status: 403 });

  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return new Response('Bad request', { status: 400 }); }
  if (rel.endsWith('/')) rel += 'app.html';
  const file = path.normalize(path.join(WEB_ROOT, rel));
  if (file !== WEB_ROOT && !file.startsWith(WEB_ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
  if (/\.(md|map)$/i.test(file) || path.basename(file) === 'sw.js') return new Response('Not found', { status: 404 });

  let res;
  try { res = await net.fetch(pathToFileURL(file).toString()); } catch { return new Response('Not found', { status: 404 }); }
  if (!res.ok) return new Response('Not found', { status: 404 });
  const headers = new Headers({
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), microphone=(self)',
    'Cache-Control': 'no-cache'
  });
  return new Response(res.body, { status: 200, headers });
}

/* ------------------------------------------------------------------ */
/* Session hardening                                                   */
/* ------------------------------------------------------------------ */
function isAppOrigin(u) {
  try { return new URL(u).origin === ORIGIN; } catch { return false; }
}

function hardenSession(ses) {
  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    const fromApp = isAppOrigin(details.requestingUrl || wc.getURL());
    if (!fromApp) return callback(false);
    if (permission === 'media') {
      const types = details.mediaTypes || [];
      if (types.includes('video') || !types.includes('audio')) return callback(false);
      if (process.platform === 'darwin') {
        const ok = systemPreferences.getMediaAccessStatus('microphone') === 'granted' || (await systemPreferences.askForMediaAccess('microphone'));
        return callback(Boolean(ok));
      }
      return callback(true);
    }
    callback(['clipboard-sanitized-write', 'fullscreen'].includes(permission));
  });
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    if (requestingOrigin !== ORIGIN && !isAppOrigin(requestingOrigin)) return false;
    if (permission === 'media') return !details || details.mediaType !== 'video';
    return ['clipboard-sanitized-write', 'fullscreen'].includes(permission);
  });
  ses.setDevicePermissionHandler(() => false);
  ses.on('select-hid-device', (e) => e.preventDefault());
  ses.on('select-serial-port', (e) => e.preventDefault());
  ses.on('select-usb-device', (e) => e.preventDefault());

  // YouTube (only reachable after in-app consent) requires a Referer identifying the embedding site.
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/*'] },
    (details, cb) => {
      const h = details.requestHeaders;
      if (!h.Referer || h.Referer.startsWith(SCHEME + ':')) h.Referer = PUBLIC_SITE;
      cb({ requestHeaders: h });
    }
  );
  // Everything except our own scheme and YouTube (after consent) is blocked.
  const allowedRemote = /^https:\/\/([a-z0-9-]+\.)*(youtube-nocookie\.com|youtube\.com|ytimg\.com|googlevideo\.com|ggpht\.com|gstatic\.com|google\.com|googleapis\.com|doubleclick\.net)(:443)?\//i;
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, cb) => {
    cb({ cancel: !allowedRemote.test(details.url) });
  });

  ses.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) });
  });
}

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */
function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 380, minHeight: 520,
    backgroundColor: '#050816',
    title: 'EDL Tool Suite',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      navigateOnDragDrop: false,
      spellcheck: true,
      devTools: IS_DEV
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(`${ORIGIN}/app.html`);
  return win;
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (e, url) => { if (!isAppOrigin(url)) { e.preventDefault(); openExternal(url); } });
  contents.on('will-redirect', (e, url) => { if (!isAppOrigin(url) && contents.getType() === 'window') e.preventDefault(); });
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });

  // Unsaved changes (editor): ask instead of silently blocking the close
  contents.on('will-prevent-unload', (e) => {
    const win = BrowserWindow.fromWebContents(contents);
    const de = app.getLocale().startsWith('de');
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: de ? ['Verlassen', 'Bleiben'] : ['Leave', 'Stay'], defaultId: 1, cancelId: 1,
      title: 'EDL Tool Suite', message: de ? 'Ungespeicherte Änderungen verwerfen?' : 'Discard unsaved changes?'
    });
    if (choice === 0) e.preventDefault();
  });

  // Native context menu for text fields (Electron has none by default)
  contents.on('context-menu', (_ev, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const tpl = params.isEditable
      ? [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }]
      : [{ role: 'copy' }];
    if (params.misspelledWord && params.dictionarySuggestions.length) {
      tpl.unshift(...params.dictionarySuggestions.slice(0, 4).map((s) => ({ label: s, click: () => contents.replaceMisspelling(s) })), { type: 'separator' });
    }
    Menu.buildFromTemplate(tpl).popup();
  });
});

function openExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'mailto:') return shell.openExternal(u.toString());
    if (u.protocol === 'https:' && EXTERNAL_ALLOW.has(u.hostname)) return shell.openExternal(u.toString());
  } catch { /* invalid URL → ignore */ }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* IPC (validated sender)                                              */
/* ------------------------------------------------------------------ */
ipcMain.handle('edl:clear-data', async (event) => {
  if (!event.senderFrame || !isAppOrigin(event.senderFrame.url)) throw new Error('forbidden');
  await session.defaultSession.clearStorageData();
  await session.defaultSession.clearCache();
  return true;
});

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */
function buildMenu() {
  const de = app.getLocale().startsWith('de');
  const isMac = process.platform === 'darwin';
  const tpl = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: de ? 'Ansicht' : 'View',
      submenu: [
        { role: 'reload' }, { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(IS_DEV ? [{ role: 'toggleDevTools' }] : [])
      ]
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: de ? 'Projekt auf GitHub' : 'Project on GitHub', click: () => openExternal('https://github.com/phantomcrew-de/EDL-Tools-for-Live-Video-Production') },
        { label: de ? 'Neue Version suchen …' : 'Check for new version …', click: () => openExternal('https://github.com/phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases/latest') },
        { label: de ? 'Sicherheitslücke melden' : 'Report a vulnerability', click: () => openExternal('https://github.com/phantomcrew-de/EDL-Tools-for-Live-Video-Production/security/policy') },
        { type: 'separator' },
        { label: `EDL Tool Suite ${app.getVersion()}`, enabled: false }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ------------------------------------------------------------------ */
app.whenReady().then(() => {
  protocol.handle(SCHEME, handleRequest);
  hardenSession(session.defaultSession);
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
