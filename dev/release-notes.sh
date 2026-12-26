#!/usr/bin/env bash
# Prints what CHANGELOG.md says about one version. Usage: release-notes.sh 2.0.0
set -euo pipefail
notes=$(awk -v title="## $1" '$0 == title { on = 1; next } /^## / { on = 0 } on' "$(dirname "$0")/../CHANGELOG.md" | tr -d '\r')
[ -n "${notes//[[:space:]]/}" ] || { echo "CHANGELOG.md says nothing about $1" >&2; exit 1; }
echo "$notes"
