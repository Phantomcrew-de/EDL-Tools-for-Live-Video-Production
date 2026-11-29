#!/usr/bin/env bash
# =============================================================================
#  EDL Tool Suite – GitHub aufräumen & absichern (macOS)
#
#  1. schließt offene Dependabot-Pull-Requests und löscht deren Branches
#     (Dependabot ist neu konfiguriert: künftig max. ein gebündelter PR pro Monat)
#  2. zeigt andere Branches außer main und löscht sie nur nach Rückfrage
#  3. schützt main per Ruleset: kein Löschen, kein Force-Push, CI („test“) muss grün sein
#     – Repository-Admins (du) dürfen weiterhin direkt pushen (Publish-GitHub.command)
#  4. schützt Release-Tags v* gegen Löschen/Verschieben (Admins: --retry funktioniert weiter)
#  5. Sicherheits-Einstellungen: Branches nach Merge löschen, Dependabot-Warnungen,
#     private Sicherheitsmeldungen, Secret-Scanning mit Push-Schutz
#
#  Aufruf:  ./GitHub-Aufraeumen.command   oder   bash scripts/github-maintenance.sh [--repo owner/name] [--yes] [--dry-run]
# =============================================================================
set -Eeuo pipefail

REPO="Phantomcrew-de/EDL-Tools-for-Live-Video-Production"
YES=0; DRY=0
if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'; else B=; R=; G=; Y=; C=; N=; fi
step() { printf '\n%s▶ %s%s\n' "$B$C" "$*" "$N"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s⚠%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
ask()  { (( YES )) && return 0; local a; read -r -p "$1 [j/N] " a </dev/tty || return 1; [[ "$a" =~ ^[jJyY] ]]; }
doit() { if (( DRY )); then printf '   (dry-run) %s\n' "$*"; else "$@"; fi; }
trap 'die "Abgebrochen (Zeile $LINENO). Details siehe oben."' ERR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo) shift; REPO="$1" ;;
    -y|--yes) YES=1 ;;
    --dry-run) DRY=1 ;;
    -h|--help) sed -n '2,17p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) die "Unbekannte Option: $1" ;;
  esac
  shift
done

printf '%sEDL Tool Suite · GitHub aufräumen & absichern%s  (%s)\n' "$B" "$N" "$REPO"

step "Anmeldung prüfen"
command -v gh >/dev/null || { command -v brew >/dev/null && brew install gh || die "GitHub CLI fehlt: brew install gh"; }
gh auth status -h github.com >/dev/null 2>&1 || gh auth login -h github.com -p https -w -s workflow
PERM="$(gh api "repos/$REPO" -q '.permissions.admin' 2>/dev/null || echo false)"
[[ "$PERM" == "true" ]] || die "Für $REPO werden Admin-Rechte benötigt (angemeldet als $(gh api user -q .login))."
DEFAULT="$(gh api "repos/$REPO" -q .default_branch)"
ok "Angemeldet als $(gh api user -q .login) · Admin · Standard-Branch: $DEFAULT"

# ------------------------------------------------------------------ Dependabot-PRs
step "Dependabot-Pull-Requests schließen"
MSG="Geschlossen beim Aufräumen: Die Actions sind im Haupt-Branch aktualisiert; Dependabot bündelt Updates künftig monatlich in einem PR."
PRS="$(gh pr list -R "$REPO" --state open --limit 100 --json number,headRefName,author \
  -q '.[] | select(.author.login=="app/dependabot" or .author.login=="dependabot[bot]" or (.headRefName|startswith("dependabot/"))) | "\(.number) \(.headRefName)"')"
if [[ -z "$PRS" ]]; then ok "Keine offenen Dependabot-PRs"; else
  while read -r NUM BR; do
    doit gh pr close "$NUM" -R "$REPO" --delete-branch -c "$MSG" >/dev/null
    ok "PR #$NUM geschlossen, Branch $BR gelöscht"
  done <<<"$PRS"
fi

# ------------------------------------------------------------------ übrige Branches
step "Übrige Branches"
mapfile_compat() { local l; ARR=(); while IFS= read -r l; do [[ -n "$l" ]] && ARR+=("$l"); done; }
mapfile_compat < <(gh api "repos/$REPO/branches" --paginate -q '.[].name' | grep -vx "$DEFAULT" || true)
if (( ${#ARR[@]} == 0 )); then ok "Nur $DEFAULT vorhanden"; else
  for BR in "${ARR[@]}"; do
    if [[ "$BR" == dependabot/* ]] || ask "Branch '$BR' löschen?"; then
      doit gh api -X DELETE "repos/$REPO/git/refs/heads/$BR" >/dev/null && ok "Branch $BR gelöscht"
    else
      warn "Branch $BR bleibt"
    fi
  done
fi
if git rev-parse --git-dir >/dev/null 2>&1; then git fetch -q --prune origin 2>/dev/null || true; fi

# ------------------------------------------------------------------ Rulesets
upsert_ruleset() {   # $1 = Name, stdin = JSON
  local name="$1" body id
  body="$(cat)"
  id="$(gh api "repos/$REPO/rulesets" -q ".[] | select(.name==\"$name\") | .id" 2>/dev/null | head -n1 || true)"
  if (( DRY )); then printf '   (dry-run) Ruleset „%s“ %s\n' "$name" "${id:+aktualisieren}${id:-anlegen}"; return; fi
  if [[ -n "$id" ]]; then
    gh api -X PUT "repos/$REPO/rulesets/$id" --input - <<<"$body" >/dev/null
  else
    gh api -X POST "repos/$REPO/rulesets" --input - <<<"$body" >/dev/null
  fi
}

step "Branch $DEFAULT schützen"
upsert_ruleset "main schützen" <<'JSON'
{
  "name": "main schützen",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [ { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" } ],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "do_not_enforce_on_create": false,
        "required_status_checks": [ { "context": "test", "integration_id": 15368 } ] } }
  ]
}
JSON
ok "Kein Löschen, kein Force-Push; Pull Requests brauchen grünes CI („test“). Admins dürfen direkt pushen."

step "Release-Tags v* schützen"
upsert_ruleset "Release-Tags schützen" <<'JSON'
{
  "name": "Release-Tags schützen",
  "target": "tag",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/tags/v*"], "exclude": [] } },
  "bypass_actors": [ { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" } ],
  "rules": [ { "type": "deletion" }, { "type": "non_fast_forward" }, { "type": "update" } ]
}
JSON
ok "Tags v* können nur von Admins gelöscht oder verschoben werden"

# ------------------------------------------------------------------ Einstellungen
step "Sicherheits-Einstellungen"
try() { local label="$1"; shift; if (( DRY )); then printf '   (dry-run) %s\n' "$label"; elif "$@" >/dev/null 2>&1; then ok "$label"; else warn "$label – nicht möglich (Plan/Rechte), bitte ggf. unter Settings prüfen"; fi; }
try "Branches nach Merge automatisch löschen" gh api -X PATCH "repos/$REPO" -F delete_branch_on_merge=true
try "Dependabot-Sicherheitswarnungen" gh api -X PUT "repos/$REPO/vulnerability-alerts"
try "Private Sicherheitsmeldungen (SECURITY.md)" gh api -X PUT "repos/$REPO/private-vulnerability-reporting"
try "Secret-Scanning mit Push-Schutz" gh api -X PATCH "repos/$REPO" --input - <<'JSON'
{ "security_and_analysis": { "secret_scanning": { "status": "enabled" }, "secret_scanning_push_protection": { "status": "enabled" } } }
JSON

printf '\n%s%s✓ Fertig.%s Übersicht: https://github.com/%s/settings/rules\n' "$B" "$G" "$N" "$REPO"
