#!/usr/bin/env bash
# Doppelklick im Finder: baut macOS (.dmg) + Linux (AppImage). Optionen: siehe scripts/build-macos.sh --help
cd "$(dirname "$0")" && bash scripts/build-macos.sh "$@"
status=$?
echo
read -r -p "Fertig (Exit $status). Enter zum Schließen … " _ </dev/tty || true
exit $status
