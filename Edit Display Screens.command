#!/bin/bash
set -e
cd "$(dirname "$0")"
if [[ -x /opt/homebrew/bin/python3.12 ]]; then
 exec /opt/homebrew/bin/python3.12 tools/display-editor/server.py
else
 exec python3 tools/display-editor/server.py
fi
