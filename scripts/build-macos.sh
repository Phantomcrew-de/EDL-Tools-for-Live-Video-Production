#!/usr/bin/env bash
# =============================================================================
#  EDL Tool Suite – Autobuild für macOS
#  Baut auf einem Mac:  macOS (.dmg, Apple Silicon + Intel)  und  Linux (AppImage, x86_64 + ARM64)
#
#  Aufruf:   ./Build-macOS.command            (Doppelklick im Finder)
#            bash scripts/build-macos.sh [Optionen]
#
#  Optionen: --no-mac         nur Linux bauen
#            --no-linux       nur macOS bauen
#            --arch arm64|x64 nur eine Architektur (Standard: beide)
#            --skip-tests     Tests/Security-Gate überspringen (nicht empfohlen)
#            --clean          dist/ und release/ vorher löschen
#            --install-node   Node.js 22 per Homebrew installieren, falls es fehlt
#            -h, --help       Hilfe
#
#  Signieren: Ist ein „Developer ID Application“-Zertifikat im Schlüsselbund (oder CSC_LINK gesetzt),
#  wird automatisch signiert; mit APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID auch notarisiert.
#  Sonst wird ad-hoc signiert (läuft, zeigt beim ersten Start aber den Gatekeeper-Hinweis).
# =============================================================================
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BUILD_MAC=1; BUILD_LINUX=1; SKIP_TESTS=0; CLEAN=0; INSTALL_NODE=0; ARCHS=(--arm64 --x64)
NODE_MIN_MAJOR=22; NODE_MIN_MINOR=12

if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'; else B=; R=; G=; Y=; C=; N=; fi
step() { printf '\n%s▶ %s%s\n' "$B$C" "$*" "$N"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s⚠%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
trap 'die "Build abgebrochen (Zeile $LINENO). Details siehe Ausgabe oben."' ERR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-mac) BUILD_MAC=0 ;;
    --no-linux) BUILD_LINUX=0 ;;
    --arch) shift; [[ "${1:-}" =~ ^(arm64|x64)$ ]] || die "--arch erwartet arm64 oder x64"; ARCHS=(--"$1") ;;
    --skip-tests) SKIP_TESTS=1 ;;
    --clean) CLEAN=1 ;;
    --install-node) INSTALL_NODE=1 ;;
    -h|--help) sed -n '2,22p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) die "Unbekannte Option: $1 (siehe --help)" ;;
  esac
  shift
done
(( BUILD_MAC || BUILD_LINUX )) || die "Nichts zu bauen (--no-mac und --no-linux gleichzeitig)."

printf '%sEDL Tool Suite · Autobuild macOS%s  (%s)\n' "$B" "$N" "$ROOT"

# ---------------------------------------------------------------- Voraussetzungen
step "Voraussetzungen prüfen"
[[ "$(uname -s)" == "Darwin" ]] || die "Dieses Skript läuft nur auf macOS. Unter Windows: Build-Windows.cmd verwenden."
ok "macOS $(sw_vers -productVersion) · $(uname -m)"

if ! xcode-select -p >/dev/null 2>&1; then
  warn "Xcode Command Line Tools fehlen – Installation wird gestartet. Danach das Skript erneut ausführen."
  xcode-select --install || true
  exit 1
fi
ok "Xcode Command Line Tools"

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local v; v="$(node -p 'process.versions.node')"
  local maj="${v%%.*}" rest="${v#*.}"; local min="${rest%%.*}"
  (( maj > NODE_MIN_MAJOR || (maj == NODE_MIN_MAJOR && min >= NODE_MIN_MINOR) ))
}
if ! node_ok; then
  if (( INSTALL_NODE )) && command -v brew >/dev/null 2>&1; then
    step "Node.js 22 über Homebrew installieren"
    brew install node@22
    export PATH="$(brew --prefix node@22)/bin:$PATH"
  fi
  node_ok || die "Node.js ≥ ${NODE_MIN_MAJOR}.${NODE_MIN_MINOR} wird benötigt (gefunden: $(node -v 2>/dev/null || echo keins)).
   → https://nodejs.org (LTS) installieren oder:  bash scripts/build-macos.sh --install-node  (benötigt Homebrew)"
fi
ok "Node.js $(node -v) · npm $(npm -v)"

FREE_GB=$(df -g "$ROOT" | awk 'NR==2 {print $4}')
(( FREE_GB >= 4 )) || warn "Nur ${FREE_GB} GB frei – für beide Plattformen werden ca. 4 GB benötigt."

# ---------------------------------------------------------------- Abhängigkeiten
if (( CLEAN )); then step "Aufräumen"; rm -rf dist release; ok "dist/ und release/ gelöscht"; fi

step "Abhängigkeiten installieren"
if [[ -f package-lock.json ]]; then
  npm ci --no-fund
else
  warn "Keine package-lock.json gefunden – sie wird jetzt erzeugt. Bitte danach committen (reproduzierbare Builds)."
  npm install --no-fund
fi
ok "node_modules bereit"

# ---------------------------------------------------------------- Prüfen
step "Service Worker & SBOM erzeugen"
node scripts/build-sw.mjs
node scripts/sbom-web.mjs
if (( SKIP_TESTS )); then
  warn "Tests übersprungen (--skip-tests)"
else
  step "Tests & Security-Gate"
  npm test
  node scripts/check-security.mjs
fi

# ---------------------------------------------------------------- macOS
if (( BUILD_MAC )); then
  step "macOS bauen (${ARCHS[*]})"
  if [[ -n "${CSC_LINK:-}" ]] || security find-identity -v -p codesigning 2>/dev/null | grep -q "Developer ID Application"; then
    ok "Developer-ID-Zertifikat gefunden → signierter Build"
    [[ -n "${APPLE_ID:-}" && -n "${APPLE_TEAM_ID:-}" ]] && ok "Notarisierung aktiv (APPLE_ID/APPLE_TEAM_ID)" || warn "Ohne APPLE_ID/APPLE_APP_SPECIFIC_PASSWORD/APPLE_TEAM_ID wird nicht notarisiert."
    npx --no-install electron-builder --mac dmg "${ARCHS[@]}" --publish never
  else
    warn "Kein Developer-ID-Zertifikat → ad-hoc-Signatur (beim ersten Start: Rechtsklick → Öffnen)."
    # Leere Secrets aus CI dürfen electron-builder nicht zur Signatur/Notarisierung verleiten
    unset CSC_LINK CSC_KEY_PASSWORD APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_TEAM_ID
    export CSC_IDENTITY_AUTO_DISCOVERY=false
    for A in "${ARCHS[@]}"; do
      ARCH="${A#--}"
      [[ "$ARCH" == "arm64" ]] && APPDIR="dist/mac-arm64" || APPDIR="dist/mac"
      rm -rf "$APPDIR"
      step "macOS $ARCH: App-Bundle"
      npx --no-install electron-builder --mac dir "--$ARCH" -c.mac.identity=null --publish never
      APP="$(find "$APPDIR" -maxdepth 1 -name '*.app' -print -quit)"
      [[ -n "$APP" ]] || die "App-Bundle in $APPDIR nicht gefunden."
      step "macOS $ARCH: ad-hoc signieren"
      xattr -cr "$APP"
      codesign --force --deep --sign - --entitlements build/entitlements.adhoc.plist "$APP"
      codesign --verify --deep --strict --verbose=2 "$APP"
      step "macOS $ARCH: DMG"
      npx --no-install electron-builder --mac dmg "--$ARCH" --prepackaged "$APP" -c.mac.identity=null --publish never
    done
  fi
  ok "macOS fertig"
fi

# ---------------------------------------------------------------- Linux
if (( BUILD_LINUX )); then
  step "Linux AppImage bauen (${ARCHS[*]})"
  npx --no-install electron-builder --linux AppImage "${ARCHS[@]}" --publish never
  ok "Linux fertig"
fi

# ---------------------------------------------------------------- Einsammeln
step "Artefakte einsammeln"
node scripts/collect-artifacts.mjs
cp sbom/edl-tool-suite.web.cdx.json release/ 2>/dev/null || true

printf '\n%s%s✓ Fertig.%s Dateien in: %s/release\n' "$B" "$G" "$N" "$ROOT"
ls -lh release | sed '1d'
[[ -t 1 ]] && command -v open >/dev/null 2>&1 && open "$ROOT/release" || true
