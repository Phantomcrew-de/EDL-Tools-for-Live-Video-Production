#!/bin/bash
# Doppelklick im Finder: Dependabot-Branches aufräumen und main/Release-Tags auf GitHub schützen.
cd "$(dirname "$0")" || exit 1
bash scripts/github-maintenance.sh "$@"
status=$?
echo
read -r -p "Fertig (Status $status). Enter zum Schließen …" _ </dev/tty
exit $status
