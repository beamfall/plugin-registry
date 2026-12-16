#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/packed"
beamfall-plugin pack --bundle sample-skin/bundle.json --manifest sample-skin/manifest.json --out "$tmp/packed/sample-skin.bfp"
beamfall-plugin repo build --test-only --dir "$tmp/packed" --out "$tmp/site" \
  --base-url https://registry.beamfall.com/sample \
  --sign-key "${1:?pass the path to the private signing key}" --key-id pages-sample \
  --sequence "$(date +%s)" --checks-version 1 --allow-third-party
mkdir -p site/sample/artifacts
for file in "$tmp/site"/artifacts/*.bfp; do
  target="site/sample/artifacts/$(basename "$file")"
  if test -e "$target"; then cmp "$file" "$target"; fi
done
if test -f site/sample/revocations.json; then cp site/sample/revocations.json "$tmp/site/"; fi
cp -R "$tmp/site/"* site/sample/
node verify.mjs
