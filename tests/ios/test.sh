#!/bin/bash
set -euo pipefail
device=$(xcrun simctl list devices available --json | python3 -c '
import json, sys
phones=[(key,d) for key, values in json.load(sys.stdin)["devices"].items()
        if ".iOS-" in key for d in values if d["name"].startswith("iPhone")]
assert phones, "An iPhone simulator is required"
_,d=max(phones,key=lambda row:(row[0],row[1]["name"].endswith("Pro")))
print(d["udid"])
')
echo "Selected device:"
xcrun simctl list devices available | grep -F "$device"
bundle=org.donrashid.WebKitChecks
app=$(mktemp -d)/Checks.app
mkdir "$app"
cat > "$app/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$bundle</string>
<key>CFBundleName</key><string>Checks</string>
<key>CFBundleExecutable</key><string>Checks</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>UILaunchScreen</key><dict/>
<key>UIDeviceFamily</key><array><integer>1</integer></array>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
xcrun --sdk iphonesimulator swiftc -swift-version 5 -parse-as-library \
  -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
  -target "$(uname -m)-apple-ios17.0-simulator" tests/ios/Checks.swift -o "$app/Checks"
codesign --force --sign - "$app"
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
python3 -m http.server --bind 127.0.0.1 8976 >"$RUNNER_TEMP/http.log" 2>&1 &
server=$!
trap 'kill "$server" || true' EXIT
curl --retry 4 --retry-connrefused -fsS http://127.0.0.1:8976/ -o /dev/null
xcrun simctl launch "$device" "$bundle"
container=$(xcrun simctl get_app_container "$device" "$bundle" data)
for n in {1..125}; do
  if [[ -s "$container/Documents/checks.txt" ]]; then
    cat "$container/Documents/checks.txt"
    grep -q 'RESULT OK' "$container/Documents/checks.txt"
    exit
  fi
  sleep 1
done
tail -35 "$RUNNER_TEMP/http.log"
exit 1
