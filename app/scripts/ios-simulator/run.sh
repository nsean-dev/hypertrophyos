#!/usr/bin/env bash
set -euo pipefail
verify_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$verify_root"
verify_ios="$verify_root/app/ios/App"
verify_out="$verify_ios/build/verification-results"
mkdir -p "$verify_out"
xcrun simctl list devices available --json > "$verify_out/available-devices.json"
read -r verify_runtime verify_type < <(python3 - "$verify_out/available-devices.json" <<'PY'
import json, sys
devices = json.load(open(sys.argv[1]))['devices']
for runtime, rows in reversed(list(devices.items())):
    for row in rows:
        if 'iOS' in runtime and 'iPhone' in row['name']:
            print(runtime, row['deviceTypeIdentifier'])
            sys.exit(0)
sys.exit('No available iPhone simulator runtime')
PY
)
verify_device="$(xcrun simctl create HypertrophyOS-verification "$verify_type" "$verify_runtime")"
cleanup() {
  node app/scripts/ios-simulator/prepare.mjs --cleanup
  xcrun simctl shutdown "$verify_device" || true
  xcrun simctl delete "$verify_device" || true
}
trap cleanup EXIT
printf '%s\n' "$verify_runtime $verify_type $verify_device" > "$verify_out/destination.txt"
xcodebuild -version > "$verify_out/xcode-version.txt"
xcrun simctl boot "$verify_device"
xcrun simctl bootstatus "$verify_device" -b
xcrun simctl install "$verify_device" "$verify_ios/build/Build/Products/Debug-iphonesimulator/App.app"
xcrun simctl launch "$verify_device" com.hypertrophyos.app
sleep 5
xcrun simctl io "$verify_device" screenshot "$verify_out/production-first-launch.png"
xcrun simctl terminate "$verify_device" com.hypertrophyos.app
node app/scripts/ios-simulator/prepare.mjs
set +e
xcodebuild -project "$verify_ios/App.xcodeproj" -scheme SimulatorVerification \
  -configuration Debug -destination "platform=iOS Simulator,id=$verify_device" \
  -derivedDataPath "$verify_ios/build" -resultBundlePath "$verify_out/SimulatorVerification.xcresult" \
  -parallel-testing-enabled NO CODE_SIGNING_ALLOWED=NO test \
  > "$verify_out/xcode-test.log" 2>&1
verify_result=$?
set -e
tail -60 "$verify_out/xcode-test.log"
python3 - "$verify_out" <<'PY'
from pathlib import Path
import sys
out = Path(sys.argv[1])
lines = (out / 'xcode-test.log').read_text().splitlines()
summary = '\n'.join(line for line in lines if any(marker in line for marker in (
    'error:', 'Test Case ', 'Executed ', '** TEST ', 'XCTSkip', 'skipped (',
))) + '\n'
(out / 'test-summary.txt').write_text(summary)
print(summary)
PY
if verify_container="$(xcrun simctl get_app_container "$verify_device" com.hypertrophyos.app data)"; then
  mkdir -p "$verify_out/exported-files"
  find "$verify_container/Library/Caches" -maxdepth 1 -name 'simulator-*' -type f \
    -exec cp {} "$verify_out/exported-files/" \;
fi
xcrun simctl io "$verify_device" screenshot "$verify_out/final-screen.png" || true
exit "$verify_result"
