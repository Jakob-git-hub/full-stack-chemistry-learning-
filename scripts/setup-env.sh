#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

copy_template() {
  local template="$1"
  local destination="$2"
  local template_path="$repo_root/$template"
  local destination_path="$repo_root/$destination"

  if [[ -e "$destination_path" ]]; then
    printf 'Keeping existing %s\n' "$destination"
    return
  fi

  cp "$template_path" "$destination_path"
  printf 'Created %s from %s\n' "$destination" "$template"
}

copy_template frontend/.env.example frontend/.env
copy_template backend/.env.example backend/.env
copy_template chem_spider/.env.spider.example chem_spider/.env
