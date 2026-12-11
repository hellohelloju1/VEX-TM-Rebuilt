#!/bin/bash
cd "$(dirname "$0")" || exit 1
if [[ -x /opt/homebrew/bin/python3.12 ]]; then py=/opt/homebrew/bin/python3.12; else py=python3; fi
"$py" tools/rebuild-windows-actions.py "$@"
result=$?
if [[ $result -ne 0 && -t 0 ]]; then read -r -p 'Press Return to close. ' unused; fi
exit "$result"
