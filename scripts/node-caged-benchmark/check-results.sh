#!/usr/bin/env bash
set -euo pipefail

scratch=$1
shift
missing=()
for variant in "$@"; do
  if ! compgen -G "$scratch/results/$variant-*.json" >/dev/null; then
    missing+=("$variant")
  fi
done

if ((${#missing[@]})); then
  printf 'MISSING variants: %s\n' "$(IFS=', '; echo "${missing[*]}")"
  exit 1
fi
