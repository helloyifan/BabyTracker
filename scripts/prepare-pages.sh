#!/usr/bin/env bash
set -euo pipefail

app_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
site_dir="${1:-}"
if [[ -z "$site_dir" || ! -f "$site_dir/render.rb" || ! -d "$site_dir/.git" ]]; then
  printf 'Usage: %s /path/to/yfjd01.github.io\n' "$0" >&2
  exit 1
fi
site_dir="$(cd "$site_dir" && pwd)"
target="$site_dir/baby"
if [[ -e "$target" && ! -f "$target/.babytracker-build" ]]; then
  printf 'Refusing to replace %s: it is not marked as a BabyTracker build.\n' "$target" >&2
  exit 1
fi
cd "$app_dir"
npm run build
staging="$(mktemp -d "$site_dir/.baby-build.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
cp -R dist/. "$staging/"
touch "$staging/.babytracker-build"
if [[ -e "$target" ]]; then rm -rf "$target"; fi
mv "$staging" "$target"
printf 'Prepared BabyTracker in %s. Review and commit the website changes to publish.\n' "$target"
