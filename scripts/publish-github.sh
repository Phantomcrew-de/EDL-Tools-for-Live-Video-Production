#!/usr/bin/env bash
# =============================================================================
#  EDL Tool Suite – auf GitHub veröffentlichen (macOS)
#
#  1. prüft Werkzeuge & Anmeldung (git, Node, GitHub CLI „gh“)
#  2. erkennt den neuesten GitHub-Release-Tag, schlägt die nächste Version vor und testet
#  3. lädt den Code nach GitHub (main) – funktioniert auch, wenn der Ordner aus einem ZIP stammt
#  4. richtet GitHub Pages (Web-Version) und optional einen dauerhaften Android-Signaturschlüssel ein
#  5. erstellt den Tag vX.Y.Z → GitHub baut macOS, Windows, Linux und Android und veröffentlicht
#     das Release; die Links der Download-Seite (releases/latest/download/…) funktionieren danach.
#
#  Aufruf:   ./Publish-GitHub.command                (Doppelklick im Finder)
#            bash scripts/publish-github.sh [Optionen]
#
#  Optionen: --version 1.0.3        Version/Tag explizit setzen (Standard: Vorschlag aus letztem Release)
#            --repo owner/name      Standard: Phantomcrew-de/EDL-Tools-for-Live-Video-Production
#            --branch main          Ziel-Branch
#            --message "…"          Commit-Nachricht
#            --no-release           nur Code hochladen, keinen Tag/Build auslösen
#            --no-watch             nicht auf den Build warten
#            --skip-tests           Tests überspringen (nicht empfohlen)
#            --retry                fehlgeschlagenes Release derselben Version neu bauen (Tag wird ersetzt)
#            -y, --yes              keine Rückfragen
# =============================================================================
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REPO="Phantomcrew-de/EDL-Tools-for-Live-Video-Production"
BRANCH="main"; VERSION=""; MESSAGE=""; RELEASE=1; WATCH=1; SKIP_TESTS=0; YES=0; RETRY=0
KEY_DIR="$HOME/.edl-tool-suite"

if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'; else B=; R=; G=; Y=; C=; N=; fi
step() { printf '\n%s▶ %s%s\n' "$B$C" "$*" "$N"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s⚠%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
ask()  { (( YES )) && return 0; local a; read -r -p "$1 [j/N] " a </dev/tty || return 1; [[ "$a" =~ ^[jJyY] ]]; }
trap 'die "Abgebrochen (Zeile $LINENO). Details siehe oben – es wurde nichts halb veröffentlicht, solange kein Tag gepusht wurde."' ERR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version) shift; VERSION="${1#v}" ;;
    --repo) shift; REPO="$1" ;;
    --branch) shift; BRANCH="$1" ;;
    --message) shift; MESSAGE="$1" ;;
    --no-release) RELEASE=0 ;;
    --no-watch) WATCH=0 ;;
    --skip-tests) SKIP_TESTS=1 ;;
    --retry) RETRY=1 ;;
    -y|--yes) YES=1 ;;
    -h|--help) sed -n '2,25p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) die "Unbekannte Option: $1 (siehe --help)" ;;
  esac
  shift
done
[[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die "--repo muss die Form owner/name haben."

printf '%sEDL Tool Suite · auf GitHub veröffentlichen%s\n' "$B" "$N"

# ------------------------------------------------------------------ Werkzeuge
step "Werkzeuge prüfen"
command -v git >/dev/null || die "git fehlt – 'xcode-select --install' ausführen."
command -v node >/dev/null || die "Node.js fehlt – https://nodejs.org (LTS) installieren."
ok "git $(git --version | awk '{print $3}') · Node $(node -v)"

HAVE_GH=0
if command -v gh >/dev/null; then
  HAVE_GH=1
elif command -v brew >/dev/null && ask "GitHub CLI (gh) fehlt – jetzt mit Homebrew installieren? (empfohlen)"; then
  brew install gh && HAVE_GH=1
fi
if (( HAVE_GH )); then
  if ! gh auth status -h github.com >/dev/null 2>&1; then
    step "Bei GitHub anmelden (Browser öffnet sich)"
    gh auth login -h github.com -p https -w -s workflow
  fi
  # Workflow-Dateien (.github/workflows) dürfen nur mit dem Scope „workflow“ gepusht werden
  if ! gh auth status -h github.com 2>&1 | grep -q "workflow"; then
    step "Berechtigung „workflow“ ergänzen"
    gh auth refresh -h github.com -s workflow
  fi
  gh auth setup-git -h github.com >/dev/null
  ok "GitHub CLI angemeldet als $(gh api user -q .login)"
  gh repo view "$REPO" >/dev/null 2>&1 || die "Repository $REPO nicht erreichbar (Rechte? Name richtig?)."
else
  warn "Ohne GitHub CLI: Code & Tag werden mit git gepusht; Pages, Android-Schlüssel und Build-Überwachung musst du dann selbst einrichten."
fi

# ------------------------------------------------------------------ Version
CURRENT="$(node -p "require('./package.json').version")"
[[ "$CURRENT" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Ungültige Version in package.json: $CURRENT"
LATEST_TAG=""
if (( HAVE_GH )); then
  LATEST_TAG="$(gh api "repos/$REPO/releases/latest" -q .tag_name 2>/dev/null || true)"
fi
if [[ -z "$LATEST_TAG" ]] && command -v curl >/dev/null 2>&1; then
  LATEST_TAG="$(curl --fail --silent --show-error --location --max-time 12 \
    -H 'Accept: application/vnd.github+json' -H 'User-Agent: EDL-Tool-Suite-release-script' \
    "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null \
    | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{process.stdout.write(JSON.parse(s).tag_name||'')}catch{}})" || true)"
fi

if [[ -n "$LATEST_TAG" && "$LATEST_TAG" =~ ^v?([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
  LATEST_VERSION="${BASH_REMATCH[1]}"
  SUGGESTED="$(node - "$CURRENT" "$LATEST_VERSION" <<'NODE'
const [current, latest] = process.argv.slice(2).map((s) => s.split('.').map(Number));
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1; return 0; };
const next = cmp(current, latest) > 0 ? current : [latest[0], latest[1], latest[2] + 1];
console.log(next.join('.'));
NODE
  )"
  ok "Letzter GitHub-Release: v$LATEST_VERSION · Vorschlag für dieses Release: v$SUGGESTED"
else
  warn "Neuester GitHub-Release konnte nicht ermittelt werden. Verwende package.json als Ausgangspunkt."
  SUGGESTED="$(node - "$CURRENT" <<'NODE'
const v = process.argv[2].split('.').map(Number); v[2] += 1; console.log(v.join('.'));
NODE
  )"
fi

if [[ -z "$VERSION" ]]; then
  VERSION="$SUGGESTED"
  if (( ! YES )); then
    read -r -p "Release-Version [$SUGGESTED] (Enter übernimmt den Vorschlag): " ENTERED </dev/tty || die "Keine Version eingegeben."
    VERSION="${ENTERED:-$SUGGESTED}"
  fi
fi
VERSION="${VERSION#v}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Ungültige Version: $VERSION (erwartet z. B. 1.0.6)"
TAG="v$VERSION"
step "Version $VERSION setzen"
node - "$VERSION" <<'NODE'
const fs = require('fs');
const v = process.argv[2];
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = v;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
const sub = (file, re, rep) => { const s = fs.readFileSync(file, 'utf8'); fs.writeFileSync(file, s.replace(re, rep)); };
sub('web/assets/js/ui.js', /VERSION: '[^']*'/, `VERSION: '${v}'`);
sub('web/download.html', /Version [0-9][0-9.]* ·/g, `Version ${v} ·`);
sub('web/assets/js/site.js', /'Version [0-9][0-9.]* ·/g, `'Version ${v} ·`);
NODE
ok "package.json, App-Version und Download-Seite → $VERSION"

# ------------------------------------------------------------------ Lockfile & Tests
step "Abhängigkeiten / package-lock.json"
if [[ -d node_modules ]]; then npm install --package-lock-only --no-fund --no-audit >/dev/null; else npm install --no-fund --no-audit; fi
ok "package-lock.json aktuell (wird mit committet → reproduzierbare Builds auf GitHub)"

step "Service Worker, SBOM, Tests"
node scripts/build-sw.mjs
node scripts/sbom-web.mjs
if (( SKIP_TESTS )); then warn "Tests übersprungen"; else npm test; node scripts/check-security.mjs; fi

# ------------------------------------------------------------------ Git
step "Git vorbereiten"
REMOTE_URL="https://github.com/$REPO.git"
if [[ ! -d .git ]]; then
  warn "Dieser Ordner ist noch kein Git-Repository (z. B. aus einem ZIP) – er wird mit $REPO verbunden."
  git init -q -b "$BRANCH"
  git remote add origin "$REMOTE_URL"
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REMOTE_URL"
# Repo wurde umbenannt/verschoben → Remote auf die aktuelle Adresse setzen
[[ "$(git remote get-url origin)" == "$REMOTE_URL" ]] || git remote set-url origin "$REMOTE_URL"
git config user.name >/dev/null || git config user.name "$( (( HAVE_GH )) && gh api user -q '.name // .login' || echo 'EDL Tool Suite')"
git config user.email >/dev/null || git config user.email "$( (( HAVE_GH )) && echo "$(gh api user -q .id)+$(gh api user -q .login)@users.noreply.github.com" || echo 'noreply@users.noreply.github.com')"
git fetch -q origin --tags
if git rev-parse -q --verify "origin/$BRANCH" >/dev/null; then
  if ! git rev-parse -q --verify HEAD >/dev/null; then
    # frisch initialisiert: Verlauf von GitHub übernehmen, Arbeitsordner bleibt unverändert
    git reset -q --mixed "origin/$BRANCH"
  elif ! git merge-base --is-ancestor "origin/$BRANCH" HEAD; then
    die "Der Branch $BRANCH auf GitHub enthält Änderungen, die hier fehlen. Bitte zuerst 'git pull --rebase origin $BRANCH'."
  fi
fi

if git ls-remote --exit-code --tags origin "refs/tags/$TAG" >/dev/null 2>&1 && (( RELEASE )); then
  if (( RETRY )) || ask "Tag $TAG existiert schon (z. B. von einem fehlgeschlagenen Build). Ersetzen und neu bauen?"; then
    (( HAVE_GH )) && gh release delete "$TAG" -R "$REPO" -y >/dev/null 2>&1 || true
    git push -q origin ":refs/tags/$TAG"
    ok "Alter Tag $TAG entfernt"
  else
    die "Tag $TAG existiert bereits. Neu bauen mit --retry oder neue Version: --version X.Y.Z"
  fi
fi
git tag -d "$TAG" >/dev/null 2>&1 || true

git add -A
if git diff --cached --quiet; then
  ok "Keine Änderungen zu committen"
else
  echo
  git diff --cached --stat | tail -n 25
  printf '\n%s%s Dateien geändert%s (alte Versionen werden auf GitHub gelöscht, siehe CHANGELOG).\n' "$B" "$(git diff --cached --name-only | wc -l | tr -d ' ')" "$N"
  ask "Diese Änderungen nach $REPO ($BRANCH) hochladen?" || die "Abgebrochen – nichts hochgeladen."
  git commit -q -m "${MESSAGE:-Release $TAG: EDL Tool Suite – Desktop-, Android- und Web-App}"
  ok "Commit erstellt"
fi

step "Hochladen (git push)"
git push -u origin "HEAD:$BRANCH"
ok "Code ist auf GitHub ($BRANCH)"

# ------------------------------------------------------------------ GitHub einrichten
if (( HAVE_GH )); then
  step "GitHub Pages (Web-Version + Download-Seite)"
  if gh api "repos/$REPO/pages" >/dev/null 2>&1; then
    gh api -X PUT "repos/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 && ok "Pages-Quelle: GitHub Actions" || warn "Pages-Quelle bitte manuell auf „GitHub Actions“ stellen (Settings → Pages)."
  else
    gh api -X POST "repos/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 && ok "Pages aktiviert (Quelle: GitHub Actions)" || warn "Pages konnte nicht aktiviert werden – Settings → Pages → Source: GitHub Actions."
  fi
  gh workflow run pages.yml --ref "$BRANCH" >/dev/null 2>&1 && ok "Pages-Deployment gestartet" || true

  step "Android-Signaturschlüssel"
  if gh secret list -R "$REPO" 2>/dev/null | grep -q '^ANDROID_KEYSTORE_BASE64'; then
    ok "Dauerhafter Schlüssel ist bereits als Secret hinterlegt"
  elif { for J in /opt/homebrew/opt/openjdk*/bin /usr/local/opt/openjdk*/bin; do [[ -x "$J/keytool" ]] && PATH="$J:$PATH"; done; command -v keytool >/dev/null && keytool -help >/dev/null 2>&1; }; then
    if ask "Dauerhaften Android-Schlüssel anlegen und als GitHub-Secret speichern? (sonst müssen Nutzer bei jedem Update neu installieren)"; then
      mkdir -p "$KEY_DIR" && chmod 700 "$KEY_DIR"
      KS="$KEY_DIR/android-release.jks"
      if [[ -f "$KS" ]]; then
        PASS="$(security find-generic-password -a edl-tool-suite -s "EDL Tool Suite Android Keystore" -w 2>/dev/null || true)"
        [[ -n "$PASS" ]] || { read -r -s -p "Passwort für vorhandenen $KS: " PASS </dev/tty; echo; }
      else
        PASS="$(openssl rand -hex 24)"
        keytool -genkeypair -noprompt -keystore "$KS" -alias edl -keyalg RSA -keysize 4096 -validity 10000 \
          -storepass "$PASS" -keypass "$PASS" -dname "CN=EDL Tool Suite, O=Phantomcrew, C=DE" >/dev/null
        chmod 600 "$KS"
        security add-generic-password -U -a edl-tool-suite -s "EDL Tool Suite Android Keystore" -w "$PASS"
        ok "Schlüssel erstellt: $KS (Passwort im macOS-Schlüsselbund)"
      fi
      base64 -i "$KS" | gh secret set ANDROID_KEYSTORE_BASE64 -R "$REPO"
      printf '%s' "$PASS" | gh secret set ANDROID_KEYSTORE_PASS -R "$REPO"
      printf '%s' "$PASS" | gh secret set ANDROID_KEY_PASS -R "$REPO"
      printf 'edl' | gh secret set ANDROID_KEY_ALIAS -R "$REPO"
      unset PASS
      ok "Secrets gesetzt. WICHTIG: $KS sicher sichern – ohne ihn sind keine Updates der Android-App möglich."
    else
      warn "Ohne dauerhaften Schlüssel signiert GitHub jedes APK mit einem Einmal-Schlüssel."
    fi
  else
    warn "Kein Java (keytool) gefunden → APK wird mit Einmal-Schlüssel signiert. Für Updates ohne Neuinstallation: JDK installieren ('brew install openjdk@21') und dieses Skript erneut starten."
  fi
fi

# ------------------------------------------------------------------ Release
if (( ! RELEASE )); then
  printf '\n%s%s✓ Hochgeladen.%s Kein Release erstellt (--no-release).\n' "$B" "$G" "$N"
  exit 0
fi

step "Release $TAG auslösen"
PUSHED_AT="$(date -u -v-30S +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u +%Y-%m-%dT%H:%M:%SZ)"
git tag -a "$TAG" -m "EDL Tool Suite $TAG"
git push origin "$TAG"
ok "Tag $TAG gepusht → GitHub baut jetzt macOS, Windows, Linux und Android (ca. 15–25 Minuten)"

RELEASE_URL="https://github.com/$REPO/releases/tag/$TAG"
PAGES_URL="https://${REPO%%/*}.github.io/${REPO#*/}/download.html"

if (( HAVE_GH && WATCH )); then
  step "Build verfolgen"
  RUN_ID=""
  # nur den Lauf, der durch diesen Push entstanden ist (nicht einen älteren, fehlgeschlagenen)
  for _ in $(seq 1 45); do
    RUN_ID="$(gh run list -R "$REPO" --workflow release.yml --event push --limit 10 --json databaseId,headBranch,createdAt -q ".[] | select(.headBranch==\"$TAG\" and .createdAt >= \"$PUSHED_AT\") | .databaseId" 2>/dev/null | head -n1 || true)"
    [[ -n "$RUN_ID" ]] && break
    sleep 4
  done
  if [[ -n "$RUN_ID" ]]; then
    trap - ERR
    if gh run watch "$RUN_ID" -R "$REPO" --exit-status --interval 20; then
      ok "Build erfolgreich – Release veröffentlicht"
      gh release view "$TAG" -R "$REPO" --json assets -q '.assets[].name' | sed 's/^/   • /'
    else
      warn "Build fehlgeschlagen – Ende des Fehler-Logs:"
      LOG="$ROOT/release-failed-$TAG.log"
      gh run view "$RUN_ID" -R "$REPO" --log-failed > "$LOG" 2>&1 || true
      grep -v -E '^\S+\s+\S+\s+[0-9T:.-]+Z\s*$' "$LOG" | tail -n 60 | cut -c1-400
      warn "Komplettes Log gespeichert: $LOG  (bitte bei Rückfragen mitschicken)"
      warn "Nach dem Beheben einfach erneut starten:  ./Publish-GitHub.command --retry"
      exit 1
    fi
  else
    warn "Build-Lauf nicht gefunden – im Browser prüfen: https://github.com/$REPO/actions"
  fi
fi

printf '\n%s%s✓ Fertig.%s\n   Release:        %s\n   Download-Seite: %s\n   Actions:        https://github.com/%s/actions\n' "$B" "$G" "$N" "$RELEASE_URL" "$PAGES_URL" "$REPO"
[[ -t 1 ]] && command -v open >/dev/null && open "$RELEASE_URL" || true
