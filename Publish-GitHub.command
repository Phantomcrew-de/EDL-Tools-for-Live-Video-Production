#!/bin/bash
# Doppelklick im Finder: lädt die EDL Tool Suite nach GitHub und baut das Release (macOS, Windows, Linux, Android).
cd "$(dirname "$0")" || exit 1
bash scripts/publish-github.sh "$@"
status=$?
echo
read -r -p "Fertig (Status $status). Enter zum Schließen …" _ </dev/tty
exit $status
