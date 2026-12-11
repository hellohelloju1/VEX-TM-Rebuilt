#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Cargo can report success after a failed strip operation on a full disk.
# Check space and the actual executable, not just Cargo's exit status.
for storage_path in "${CARGO_TARGET_DIR:-target}" "${TMRS_PACKAGE_DIR:-$PWD/dist}"; do
  while [[ ! -d "$storage_path" ]]; do storage_path="$(dirname "$storage_path")"; done
  available_kb="$(df -Pk "$storage_path" | awk 'NR==2 {print $4}')"
  if [[ ! "$available_kb" =~ ^[0-9]+$ ]] || (( available_kb < 1048576 )); then
    printf 'Build stopped: at least 1 GiB free is required on %s (available: %s KiB).\n' "$storage_path" "${available_kb:-unknown}" >&2
    exit 1
  fi
done
cargo build --locked --bin tournament-manager-rs
binary="${CARGO_TARGET_DIR:-target}/debug/tournament-manager-rs"
validate_executable() {
  local executable="$1"
  if [[ ! -x "$executable" ]] || [[ "$(file -b "$executable")" != *Mach-O*executable* ]]; then
    printf 'Build stopped: %s is not a runnable Mach-O executable. Check the build log and free disk space; no new app was published.\n' "$executable" >&2
    exit 1
  fi
  xcrun otool -hv "$executable" >/dev/null
  xcrun lipo "$executable" -verify_arch "$(uname -m)"
}
validate_executable "$binary"
app_dir="${TMRS_PACKAGE_DIR:-$PWD/dist}/Tournament Manager Rust.app"
mkdir -p "$app_dir/Contents/MacOS" "$app_dir/Contents/Resources/Sounds"
clang -mmacosx-version-min=12.0 -fobjc-arc -O2 -framework AppKit -framework CoreText -framework CoreGraphics native/report_pdf.m -o "$app_dir/Contents/Resources/report-pdf"
cp frontend/fonts/ReadexPro.ttf "$app_dir/Contents/Resources/ReadexPro.ttf"
cp frontend/fonts/OFL.txt "$app_dir/Contents/Resources/font-OFL.txt"
cp assets/v5field-darwin-amd64.so "$app_dir/Contents/Resources/v5field-darwin-amd64.so"
codesign --force --sign - "$app_dir/Contents/Resources/report-pdf"
codesign --force --sign - "$app_dir/Contents/Resources/v5field-darwin-amd64.so"
cp assets/Sounds/*.wav "$app_dir/Contents/Resources/Sounds/"
cp "$binary" "$app_dir/Contents/MacOS/tournament-manager-rs"
validate_executable "$app_dir/Contents/MacOS/tournament-manager-rs"
clang -arch x86_64 -mmacosx-version-min=10.13 -std=c11 -O2 -o "$app_dir/Contents/Resources/v5-bridge" native/v5_bridge.c
cat > "$app_dir/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Tournament Manager Rust</string>
<key>CFBundleDisplayName</key><string>Tournament Manager Rust</string>
<key>CFBundleIdentifier</key><string>local.tmrs.proof-of-concept</string>
<key>CFBundleExecutable</key><string>tournament-manager-rs</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.3.0</string>
<key>CFBundleVersion</key><string>3</string>
<key>NSHighResolutionCapable</key><true/>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSLocalNetworkUsageDescription</key><string>Connect to tournament servers and displays on your local network.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>
</dict></plist>
PLIST
codesign --force --sign - "$app_dir/Contents/Resources/v5-bridge"
codesign --force --sign - "$app_dir"
codesign --verify --deep --strict "$app_dir"
validate_executable "$app_dir/Contents/MacOS/tournament-manager-rs"
ditto -c -k --sequesterRsrc --keepParent "$app_dir" "$(dirname "$app_dir")/Tournament-Manager-Tauri-macOS.zip"
printf 'Packaged: %s\n' "$app_dir"
