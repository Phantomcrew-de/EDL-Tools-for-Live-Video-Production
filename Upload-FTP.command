#!/bin/bash
# Doppelklick im Finder: Web-Version bauen und sicher (SFTP/FTPS) auf den eigenen Webspace hochladen.
cd "$(dirname "$0")" || exit 1
bash scripts/upload-ftp.sh "$@"
status=$?
echo
read -r -p "Fertig (Status $status). Enter zum Schließen …" _ </dev/tty
exit $status
