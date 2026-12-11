#!/bin/bash
# Double-click in Finder, or run with --no-open for a terminal-only build.
set -euo pipefail
source_root="$(cd "$(dirname "$0")" && pwd)"
workspace_root="$(cd "$source_root/../.." && pwd)"
open_output=1
check_only=0
for argument in "$@"; do
  case "$argument" in
    --no-open) open_output=0 ;;
    --check) check_only=1; open_output=0 ;;
    --help|-h) printf 'Double-click this file to rebuild Tournament Manager.\nOptions: --no-open (skip Finder), --check (check prerequisites only).\n'; exit 0 ;;
    *) printf 'Unknown option: %s\n' "$argument"; exit 2 ;;
  esac
done
if [[ "$(uname -s)" != Darwin ]]; then
  printf 'This launcher builds the macOS app. For Windows, use tools/package-windows.ps1.\n'; exit 1
fi
# Reuse the isolated toolchain/cache from this workspace when present.
if [[ -x "$workspace_root/work/cargo/bin/cargo" && -d "$workspace_root/work/rustup" ]]; then
  export PATH="$workspace_root/work/cargo/bin:$PATH"
  export RUSTUP_HOME="${RUSTUP_HOME:-$workspace_root/work/rustup}"
  export CARGO_HOME="${CARGO_HOME:-$workspace_root/work/cargo}"
  export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$workspace_root/work/tauri-target}"
  output_dir="${TMRS_PACKAGE_DIR:-$(dirname "$source_root")}"
else
  export PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
  output_dir="${TMRS_PACKAGE_DIR:-$source_root/dist}"
fi
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-1}"
mkdir -p "$source_root/dist" "$output_dir"
output_dir="$(cd "$output_dir" && pwd)"
log_file="$source_root/dist/build-$(date +%Y%m%d-%H%M%S)-$$.log"
if [[ -z "${TMRS_REBUILD_LOG_PATH:-}" ]]; then
  export TMRS_REBUILD_LOG_PATH="$log_file"
  set +e
  /bin/bash "$0" "$@" 2>&1 | tee "$log_file"
  build_result=${PIPESTATUS[0]}
  exit "$build_result"
fi
log_file="$TMRS_REBUILD_LOG_PATH"
lock_dir="$source_root/dist/.rebuild.lock"
stage=''
backup=''
app_path="$output_dir/Tournament Manager Rust.app"
lock_owned=0
cleanup() {
  local result=$?
  trap - EXIT
  if [[ -n "$backup" && -d "$backup" && ! -e "$app_path" ]]; then
    mv "$backup" "$app_path" || true
  fi
  if [[ -n "$stage" && -d "$stage" ]]; then rm -rf "$stage"; fi
  if [[ "$lock_owned" == 1 ]]; then rm -f "$lock_dir/pid"; rmdir "$lock_dir" 2>/dev/null || true; fi
  if [[ "$result" != 0 ]]; then
    printf '\nBuild stopped. Details: %s\n' "$log_file"
    if [[ -t 0 && "$open_output" == 1 ]]; then read -r -p 'Press Return to close this window. ' unused || true; fi
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [[ -d "$lock_dir" ]]; then
  previous_pid="$(cat "$lock_dir/pid" 2>/dev/null || true)"
  if [[ "$previous_pid" =~ ^[0-9]+$ ]] && kill -0 "$previous_pid" 2>/dev/null; then
    printf 'A build is already running (process %s).\n' "$previous_pid"; exit 1
  fi
  rm -f "$lock_dir/pid"; rmdir "$lock_dir" 2>/dev/null || true
fi
if ! mkdir "$lock_dir" 2>/dev/null; then printf 'Another build is starting. Try again after it finishes.\n'; exit 1; fi
lock_owned=1
printf '%s\n' "$$" > "$lock_dir/pid"
printf 'Tournament Manager - macOS build\nSource: %s\nOutput: %s\nLog: %s\n\n' "$source_root" "$output_dir" "$log_file"
if ! xcrun --find clang >/dev/null 2>&1; then
  printf 'Xcode Command Line Tools are missing. Run xcode-select --install, then double-click this file again.\n'; exit 1
fi
if ! command -v cargo >/dev/null 2>&1; then
  printf 'Rust is missing. Install it from https://rustup.rs, then double-click this file again.\n'; exit 1
fi
cargo --version
rustc --version
node_path=''
if command -v node >/dev/null 2>&1; then node_path="$(command -v node)";
elif [[ -x "$workspace_root/work/rea-runtime/node_modules/node/bin/node" ]]; then node_path="$workspace_root/work/rea-runtime/node_modules/node/bin/node"; fi
if [[ -n "$node_path" ]]; then
  printf '\nChecking JavaScript syntax...\n'
  for script in "$source_root"/frontend/*.js; do "$node_path" --check "$script"; done
else
  printf '\nNode.js is not installed; optional JavaScript syntax checks skipped.\n'
fi
if [[ "$check_only" == 1 ]]; then printf '\nBuild prerequisites are ready.\n'; exit 0; fi
stage="$(mktemp -d "$output_dir/.tmrs-build.XXXXXX")"
printf '\nCompiling and packaging...\n'
TMRS_PACKAGE_DIR="$stage" /bin/bash "$source_root/tools/package-macos.sh"
# The packager checks signatures before publishing anything here.
if [[ -e "$app_path" ]]; then
  backup="$stage/previous.app"
  mv "$app_path" "$backup"
fi
mv "$stage/Tournament Manager Rust.app" "$app_path"
mv -f "$stage/Tournament-Manager-Tauri-macOS.zip" "$output_dir/Tournament-Manager-Tauri-macOS.zip"
cp "$output_dir/Tournament-Manager-Tauri-macOS.zip" "$stage/alias.zip"
mv -f "$stage/alias.zip" "$output_dir/Tournament-Manager-Rust-macOS.zip"
printf '\nBUILD COMPLETE\nApp: %s\nZIP: %s/Tournament-Manager-Tauri-macOS.zip\n' "$app_path" "$output_dir"
if [[ "$open_output" == 1 ]]; then /usr/bin/open "$output_dir" || true; fi
