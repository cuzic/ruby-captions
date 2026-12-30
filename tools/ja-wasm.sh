#!/bin/sh
# Builds the Japanese engine bundled in the extension: pronpack's WASM with only the Japanese analyzer (feature ja-only), from a
# pronpack checkout (local: ~/src/pronpack, or PRONPACK=...). Writes assets/ja/pronpack_ja.wasm (the extension's ja.wasm) and
# lib/ja-wasm.js + .d.ts (wasm-bindgen's glue, bundled into the content script). Needs the wasm32-unknown-unknown target and the
# wasm-bindgen CLI of the version pronpack pins (0.2.130). Chrome Web Store forbids code from elsewhere, so the WASM is never downloaded;
# only the dictionary is (the language pack ja-accent, assets/ja/ja.bin: pronpack's tools/ja-pack.sh, see docs/languages.md).
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
P=${PRONPACK:-$HOME/src/pronpack}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# pronpack's release profile (opt-level 3): 423,033 B at 883ff9a; z is 12% smaller but half again as slow
(cd "$P" && cargo build --release --target wasm32-unknown-unknown -p pronpack-wasm --features ja-only --target-dir "$tmp/target")
wasm-bindgen --target web --remove-name-section --remove-producers-section --out-dir "$tmp/out" "$tmp/target/wasm32-unknown-unknown/release/pronpack_wasm.wasm"
cp "$tmp/out/pronpack_wasm_bg.wasm" "$here/assets/ja/pronpack_ja.wasm"
# the glue's fallback looks for the .wasm next to it (import.meta.url, which a content script has not): lib/ja.ts always passes it
sed "s|module_or_path = new URL('pronpack_wasm_bg.wasm', import.meta.url);|throw new Error('ja.wasm: pass its URL');|" "$tmp/out/pronpack_wasm.js" > "$here/lib/ja-wasm.js"
grep -q 'import.meta' "$here/lib/ja-wasm.js" && { echo 'ja-wasm.sh: the glue still reads import.meta' >&2; exit 1; }
cp "$tmp/out/pronpack_wasm.d.ts" "$here/lib/ja-wasm.d.ts"
echo "pronpack $(git -C "$P" rev-parse --short HEAD)"
ls -l "$here/assets/ja/pronpack_ja.wasm" "$here/lib/ja-wasm.js"
