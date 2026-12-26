#!/bin/bash
set -eu
xcrun swiftc -swift-version 5 -parse-as-library tests/ios/Desktop.swift -o "$RUNNER_TEMP/desktop"
python3 -m http.server --bind 127.0.0.1 8976 >"$RUNNER_TEMP/http.log" 2>&1 &
server=$!
trap 'kill "$server" || true' EXIT
curl --retry 4 --retry-connrefused -fsS http://127.0.0.1:8976/ -o /dev/null
python3 - "$RUNNER_TEMP/desktop" <<'PY'
import sys,subprocess,xml.etree.ElementTree as ET, urllib.parse
pages=[urllib.parse.urlparse(node.text).path for node in ET.parse('sitemap.xml').findall('.//{*}loc')]
assert len(pages) > 20
subprocess.run([sys.argv[1],*pages,'/404.html'],check=True,timeout=120)
PY
