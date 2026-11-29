#!/usr/bin/env bash
# =============================================================================
#  EDL Tool Suite – Web-Version sicher auf den eigenen Webspace hochladen (macOS)
#
#  • baut das Web-Paket (npm run build:web → dist-web/htdocs + release/EDL-Tool-Suite-Web-<v>.zip)
#  • lädt per SFTP oder FTPS (FTP über TLS, Zertifikat wird geprüft) hoch – unverschlüsseltes FTP wird verweigert
#  • Passwort: Abfrage oder macOS-Schlüsselbund; es landet nie in Dateien, Logs oder der Prozessliste
#  • Server-Daten (ohne Passwort) werden in ~/.edl-tool-suite/upload.conf gemerkt
#
#  Aufruf:  ./Upload-FTP.command   oder   bash scripts/upload-ftp.sh [Optionen]
#  Optionen: --delete      Dateien im Zielordner löschen, die nicht mehr zum Paket gehören (Vorschau + Rückfrage)
#            --setup       Server-Daten neu eingeben
#            --dry-run     nur anzeigen, was übertragen würde
#            --no-build    vorhandenes dist-web/htdocs verwenden
# =============================================================================
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
CONF_DIR="$HOME/.edl-tool-suite"; CONF="$CONF_DIR/upload.conf"
KC_SERVICE="EDL Tool Suite Upload"
DELETE=0; SETUP=0; DRY=0; BUILD=1

if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'; else B=; R=; G=; Y=; C=; N=; fi
step() { printf '\n%s▶ %s%s\n' "$B$C" "$*" "$N"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s⚠%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
ask()  { local a; read -r -p "$1 [j/N] " a </dev/tty || return 1; [[ "$a" =~ ^[jJyY] ]]; }
input() { local v; read -r -p "$1${2:+ [$2]}: " v </dev/tty; printf '%s' "${v:-${2:-}}"; }
trap 'die "Abgebrochen (Zeile $LINENO)."' ERR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --delete) DELETE=1 ;; --setup) SETUP=1 ;; --dry-run) DRY=1 ;; --no-build) BUILD=0 ;;
    -h|--help) sed -n '2,15p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) die "Unbekannte Option: $1" ;;
  esac; shift
done

printf '%sEDL Tool Suite · Web-Version hochladen%s\n' "$B" "$N"

step "Werkzeuge"
command -v node >/dev/null || die "Node.js fehlt – https://nodejs.org"
if ! command -v lftp >/dev/null; then
  command -v brew >/dev/null || die "lftp fehlt. Homebrew installieren (https://brew.sh), dann: brew install lftp"
  ask "lftp (Upload-Werkzeug) fehlt – mit Homebrew installieren?" || die "Ohne lftp kein automatischer Upload. Alternativ: dist-web/htdocs mit FileZilla/Cyberduck per SFTP/FTPS hochladen."
  brew install lftp
fi
ok "lftp $(lftp --version | head -n1 | awk '{print $4}') · Node $(node -v)"

if (( BUILD )); then step "Web-Paket bauen"; node scripts/build-web-package.mjs; fi
[[ -f dist-web/htdocs/index.html ]] || die "dist-web/htdocs fehlt – ohne --no-build starten."

# ------------------------------------------------------------------ Server-Daten
PROTO=""; HOST=""; PORT=""; USERNAME=""; REMOTE_DIR=""; URL=""
[[ -f "$CONF" && $SETUP -eq 0 ]] && source "$CONF"
if [[ -z "$HOST" ]]; then
  step "Server-Daten (einmalig; Passwort wird NICHT gespeichert)"
  echo "Protokoll: 1) SFTP (empfohlen, Port 22)   2) FTPS – FTP mit TLS (Port 21)"
  case "$(input 'Auswahl' 1)" in 2) PROTO=ftps; PORT=21 ;; *) PROTO=sftp; PORT=22 ;; esac
  HOST="$(input 'Server (z. B. ftp.deine-domain.de)')"
  [[ "$HOST" =~ ^[A-Za-z0-9.-]+$ ]] || die "Ungültiger Servername."
  PORT="$(input 'Port' "$PORT")"; [[ "$PORT" =~ ^[0-9]+$ ]] || die "Ungültiger Port."
  USERNAME="$(input 'Benutzername')"; [[ -n "$USERNAME" ]] || die "Benutzername fehlt."
  REMOTE_DIR="$(input 'Zielordner auf dem Server' '/edl')"
  [[ "$REMOTE_DIR" != "/" && "$REMOTE_DIR" != "" ]] || warn "Ziel ist das Wurzelverzeichnis – --delete würde dort ALLES Fremde löschen."
  URL="$(input 'Öffentliche Adresse (für die Prüfung danach)' "https://$HOST${REMOTE_DIR%/}/")"
  mkdir -p "$CONF_DIR"; chmod 700 "$CONF_DIR"
  printf 'PROTO=%q\nHOST=%q\nPORT=%q\nUSERNAME=%q\nREMOTE_DIR=%q\nURL=%q\n' "$PROTO" "$HOST" "$PORT" "$USERNAME" "$REMOTE_DIR" "$URL" > "$CONF"
  chmod 600 "$CONF"
  ok "Gespeichert in $CONF"
fi
[[ "$PROTO" == sftp || "$PROTO" == ftps ]] || die "Nur SFTP oder FTPS erlaubt (unverschlüsseltes FTP ist unsicher)."
ok "$PROTO://$USERNAME@$HOST:$PORT$REMOTE_DIR"

# ------------------------------------------------------------------ SFTP: Server-Schlüssel prüfen
if [[ "$PROTO" == sftp ]]; then
  KH_NAME="$HOST"; [[ "$PORT" != 22 ]] && KH_NAME="[$HOST]:$PORT"
  if ! ssh-keygen -F "$KH_NAME" >/dev/null 2>&1; then
    step "Server-Schlüssel (erste Verbindung)"
    KEYS="$(ssh-keyscan -p "$PORT" -T 10 "$HOST" 2>/dev/null || true)"
    [[ -n "$KEYS" ]] || die "Server $HOST:$PORT antwortet nicht per SFTP."
    ssh-keygen -lf - <<<"$KEYS" | sed 's/^/   /'
    echo "   Vergleiche den Fingerabdruck mit den Angaben deines Hosters (Kundenmenü/Support)."
    ask "Fingerabdruck stimmt – Server dauerhaft vertrauen?" || die "Abgebrochen – Server nicht vertraut."
    mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
    printf '%s\n' "$KEYS" >> "$HOME/.ssh/known_hosts"
    ok "Server-Schlüssel gespeichert (~/.ssh/known_hosts)"
  fi
fi

# ------------------------------------------------------------------ Passwort
KC_ACCOUNT="$USERNAME@$HOST"
PASS="$(security find-generic-password -a "$KC_ACCOUNT" -s "$KC_SERVICE" -w 2>/dev/null || true)"
if [[ -n "$PASS" ]]; then ok "Passwort aus dem Schlüsselbund"; else
  read -r -s -p "Passwort für $KC_ACCOUNT: " PASS </dev/tty; echo
  [[ -n "$PASS" ]] || die "Kein Passwort."
  if ask "Passwort im macOS-Schlüsselbund speichern?"; then
    security add-generic-password -U -a "$KC_ACCOUNT" -s "$KC_SERVICE" -w "$PASS" && ok "Im Schlüsselbund gespeichert"
  fi
fi
export LFTP_PASSWORD="$PASS"; unset PASS

# ------------------------------------------------------------------ Upload
SETTINGS="set cmd:fail-exit yes; set net:max-retries 2; set net:timeout 20; set xfer:clobber on"
if [[ "$PROTO" == ftps ]]; then
  SETTINGS+="; set ftp:ssl-force true; set ftp:ssl-protect-data true; set ftp:ssl-protect-list true; set ssl:verify-certificate yes; set ftp:passive-mode true"
else
  SETTINGS+="; set sftp:auto-confirm no"
fi
MIRROR="mirror --reverse --verbose --parallel=4 --no-perms --exclude-glob .DS_Store"
(( DELETE )) && MIRROR+=" --delete"
OPEN="open --env-password -u $(printf '%q' "$USERNAME") -p $PORT $PROTO://$HOST"
DIR_Q="$(printf '%q' "$REMOTE_DIR")"

if (( DELETE )); then
  step "Vorschau (es wird noch nichts geändert)"
  lftp -c "$SETTINGS; $OPEN; mkdir -p -f $DIR_Q; $MIRROR --dry-run dist-web/htdocs $DIR_Q" | grep -E '^rm |Removing' || echo "   (nichts zu löschen)"
  ask "Diese Dateien auf dem Server löschen und hochladen?" || die "Abgebrochen."
fi

step "Hochladen nach $REMOTE_DIR"
if (( DRY )); then
  lftp -c "$SETTINGS; $OPEN; $MIRROR --dry-run dist-web/htdocs $DIR_Q"
  unset LFTP_PASSWORD; ok "Dry-run – nichts übertragen"; exit 0
fi
lftp -c "$SETTINGS; $OPEN; mkdir -p -f $DIR_Q; $MIRROR dist-web/htdocs $DIR_Q"
unset LFTP_PASSWORD
ok "Upload fertig"

# ------------------------------------------------------------------ Prüfen
if [[ -n "$URL" ]] && command -v curl >/dev/null; then
  step "Prüfen: $URL"
  HDR="$(curl -fsSIL --max-time 15 "$URL" 2>/dev/null || true)"
  if [[ -z "$HDR" ]]; then warn "Seite nicht erreichbar – Adresse/HTTPS prüfen."; else
    for h in strict-transport-security x-content-type-options x-frame-options referrer-policy permissions-policy content-security-policy; do
      if grep -qi "^$h:" <<<"$HDR"; then ok "$h"; else warn "$h fehlt (Apache ohne mod_headers? nginx: nginx.conf.example übernehmen)"; fi
    done
  fi
  echo "   Ausführlicher Test: https://securityheaders.com/?q=$URL"
fi
printf '\n%s%s✓ Fertig.%s  %s\n' "$B" "$G" "$N" "$URL"
