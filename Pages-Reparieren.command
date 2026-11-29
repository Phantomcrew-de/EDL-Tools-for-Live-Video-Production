#!/bin/bash
# Doppelklick im Finder: GitHub Pages reparieren und die Web-Version neu veröffentlichen.
cd "$(dirname "$0")" || exit 1
bash scripts/fix-pages.sh "$@"
status=$?
echo
read -r -p "Fertig (Status $status). Enter zum Schließen …" _ </dev/tty
exit $status
