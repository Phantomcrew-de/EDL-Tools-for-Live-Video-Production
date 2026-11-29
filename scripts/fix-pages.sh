#!/usr/bin/env bash
# =============================================================================
#  EDL Tool Suite – GitHub Pages reparieren & neu veröffentlichen (macOS)
#
#  1. prüft Anmeldung (gh, Berechtigung „workflow“)
#  2. stellt Pages auf „GitHub Actions“ und erlaubt der Umgebung „github-pages“ den Branch main
#  3. lädt den neuen Pages-Workflow hoch (Build-Job lädt Artefakt „github-pages“ hoch,
#     Deploy-Job veröffentlicht genau dieses – jetzt bei jedem Push auf main)
#  4. startet das Deployment, verfolgt es und prüft die Seite
#     – bei Fehler: komplettes Log in pages-failed.log (bitte mitschicken)
#
#  Aufruf:  ./Pages-Reparieren.command   oder   bash scripts/fix-pages.sh [--repo owner/name] [--yes]
# =============================================================================
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
REPO="Phantomcrew-de/EDL-Tools-for-Live-Video-Production"; BRANCH="main"; YES=0

if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'; else B=; R=; G=; Y=; C=; N=; fi
step() { printf '\n%s▶ %s%s\n' "$B$C" "$*" "$N"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s⚠%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
ask()  { (( YES )) && return 0; local a; read -r -p "$1 [j/N] " a </dev/tty || return 1; [[ "$a" =~ ^[jJyY] ]]; }
trap 'die "Abgebrochen (Zeile $LINENO). Details siehe oben."' ERR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo) shift; REPO="$1" ;; -y|--yes) YES=1 ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) die "Unbekannte Option: $1" ;;
  esac; shift
done
printf '%sEDL Tool Suite · GitHub Pages reparieren%s  (%s)\n' "$B" "$N" "$REPO"

# ------------------------------------------------------------------ Anmeldung
step "Anmeldung"
command -v git >/dev/null || die "git fehlt – 'xcode-select --install'"
command -v gh >/dev/null || { command -v brew >/dev/null && brew install gh || die "GitHub CLI fehlt: brew install gh"; }
gh auth status -h github.com >/dev/null 2>&1 || gh auth login -h github.com -p https -w -s workflow
gh auth status -h github.com 2>&1 | grep -q workflow || gh auth refresh -h github.com -s workflow
gh auth setup-git -h github.com >/dev/null
ok "Angemeldet als $(gh api user -q .login)"

# ------------------------------------------------------------------ Pages-Einstellungen
step "Pages-Einstellungen"
if gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  TYPE="$(gh api "repos/$REPO/pages" -q '.build_type // "legacy"')"
  if [[ "$TYPE" != workflow ]]; then gh api -X PUT "repos/$REPO/pages" -f build_type=workflow >/dev/null; ok "Quelle von „$TYPE“ auf „GitHub Actions“ umgestellt"; else ok "Quelle: GitHub Actions"; fi
else
  gh api -X POST "repos/$REPO/pages" -f build_type=workflow >/dev/null && ok "Pages aktiviert (Quelle: GitHub Actions)"
fi
# Umgebung github-pages: main muss deployen dürfen
if POLICY="$(gh api "repos/$REPO/environments/github-pages" -q '.deployment_branch_policy.custom_branch_policies // false' 2>/dev/null)"; then
  if [[ "$POLICY" == true ]]; then
    if gh api "repos/$REPO/environments/github-pages/deployment-branch-policies" -q '.branch_policies[].name' 2>/dev/null | grep -qx "$BRANCH"; then
      ok "Umgebung github-pages erlaubt $BRANCH"
    else
      gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" -f name="$BRANCH" -f type=branch >/dev/null \
        && ok "Umgebung github-pages: $BRANCH freigegeben" || warn "Bitte Settings → Environments → github-pages → $BRANCH erlauben"
    fi
  else
    ok "Umgebung github-pages: keine Branch-Einschränkung"
  fi
else
  ok "Umgebung github-pages wird beim ersten Deployment angelegt"
fi

# ------------------------------------------------------------------ Workflow hochladen
step "Neuen Pages-Workflow hochladen"
[[ -d .git ]] || die "Dieser Ordner ist kein Git-Repository – zuerst Publish-GitHub.command ausführen."
REMOTE_URL="https://github.com/$REPO.git"
[[ "$(git remote get-url origin 2>/dev/null)" == "$REMOTE_URL" ]] || git remote set-url origin "$REMOTE_URL"
git fetch -q origin "$BRANCH"
if ! git merge-base --is-ancestor "origin/$BRANCH" HEAD; then
  warn "Auf GitHub gibt es neuere Commits – werden übernommen (rebase)."
  git -c rebase.autoStash=true pull -q --rebase origin "$BRANCH" || die "Konflikt beim Übernehmen – bitte 'git status' prüfen."
fi
grep -q "name: github-pages" .github/workflows/pages.yml || die ".github/workflows/pages.yml ist noch die alte Version – Inhalt des neuen ZIPs hineinkopieren."
git add -A
PUSHED_AT="$(date -u -v-30S +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u +%Y-%m-%dT%H:%M:%SZ)"
PUSHED=0
if git diff --cached --quiet; then
  ok "Keine lokalen Änderungen"
else
  git diff --cached --stat | tail -n 15
  ask "Diese Änderungen nach $BRANCH hochladen?" || die "Abgebrochen."
  git commit -q -m "Pages: separate build/deploy jobs, deploy on every push to main"
  PUSHED=1
fi
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse "origin/$BRANCH")" ]]; then
  git push -q origin "HEAD:$BRANCH"; PUSHED=1; ok "Hochgeladen"
fi

# ------------------------------------------------------------------ Deployment
step "Deployment"
find_run() { gh run list -R "$REPO" --workflow pages.yml --limit 10 --json databaseId,createdAt \
  -q ".[] | select(.createdAt >= \"$PUSHED_AT\") | .databaseId" 2>/dev/null | head -n1 || true; }
RUN_ID=""
if (( PUSHED )); then for _ in $(seq 1 15); do RUN_ID="$(find_run)"; [[ -n "$RUN_ID" ]] && break; sleep 4; done; fi
if [[ -z "$RUN_ID" ]]; then
  gh workflow run pages.yml -R "$REPO" --ref "$BRANCH"
  for _ in $(seq 1 15); do RUN_ID="$(find_run)"; [[ -n "$RUN_ID" ]] && break; sleep 4; done
fi
[[ -n "$RUN_ID" ]] || die "Pages-Lauf nicht gefunden – https://github.com/$REPO/actions/workflows/pages.yml"
ok "Lauf $RUN_ID gestartet"

trap - ERR
if gh run watch "$RUN_ID" -R "$REPO" --exit-status --interval 10; then
  URL="$(gh api "repos/$REPO/pages" -q .html_url 2>/dev/null || echo "https://${REPO%%/*}.github.io/${REPO#*/}/")"
  URL="${URL%/}/"
  ok "Veröffentlicht: $URL"
  sleep 5
  for P in "" app.html download.html; do
    CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$URL$P" || echo 000)"
    [[ "$CODE" == 200 ]] && ok "$URL$P → 200" || warn "$URL$P → $CODE (CDN braucht evtl. 1–2 Minuten)"
  done
  printf '\n%s%s✓ Fertig.%s\n' "$B" "$G" "$N"
  command -v open >/dev/null && open "$URL" || true
else
  LOG="$ROOT/pages-failed.log"
  gh run view "$RUN_ID" -R "$REPO" --log > "$LOG" 2>&1 || gh run view "$RUN_ID" -R "$REPO" --log-failed > "$LOG" 2>&1 || true
  warn "Deployment fehlgeschlagen – Ende des Logs:"
  tail -n 50 "$LOG" | cut -c1-300
  warn "Komplettes Log: $LOG  (bitte mitschicken)"
  exit 1
fi
