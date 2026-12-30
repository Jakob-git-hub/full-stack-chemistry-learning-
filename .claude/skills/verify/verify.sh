#!/usr/bin/env bash
# Mirror the repo to local disk and run the CI checks there.
set -uo pipefail

target="${1:-all}"
case "$target" in all | frontend | backend) ;; *)
  echo "usage: verify.sh [all|frontend|backend]" >&2
  exit 2
  ;;
esac

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cache="${HOME}/.cache/chemvibe-verify"
copy="${cache}/repo"
failed=()

mkdir -p "$copy"
rsync -a --delete \
  --include='.env.example' --include='.env.spider.example' \
  --exclude='.env' --exclude='.env.*' \
  --exclude='.git' --exclude='node_modules' --exclude='dist' \
  --exclude='__pycache__' --exclude='.pytest_cache' --exclude='.ruff_cache' \
  "$repo/" "$copy/" || exit 1

step() {
  local name="$1"
  shift
  printf '\n=== %s ===\n' "$name"
  "$@" || failed+=("$name")
}

frontend() {
  cd "$copy/frontend" || return 1
  echo "Node $(node --version) (CI uses 20)"
  # Reinstall only when the lockfile changes.
  if ! cmp -s package-lock.json "$cache/package-lock.installed"; then
    rm -f "$cache/package-lock.installed"
    npm ci || { failed+=("frontend install"); return; }
    cp package-lock.json "$cache/package-lock.installed"
  fi
  step "frontend lint" npm run lint
  step "frontend test" npm test
  step "frontend build" npm run build
}

backend() {
  local env="$cache/py311"
  if [[ ! -x "$env/bin/python" ]]; then
    if command -v python3.11 >/dev/null; then
      python3.11 -m venv "$env"
    elif command -v conda >/dev/null; then
      conda create -y -q -p "$env" python=3.11
    else
      echo "Need python3.11 or conda" >&2
    fi
  fi
  [[ -x "$env/bin/python" ]] || { failed+=("backend setup"); return; }
  cd "$copy/backend" || return 1
  "$env/bin/python" -m pip install -q -r requirements.txt pytest pytest-asyncio ruff==0.8.4 ||
    { failed+=("backend install"); return; }
  step "backend lint" "$env/bin/python" -m ruff check main.py olympiad.py grading.py
  step "backend test" "$env/bin/python" -m pytest -q
}

[[ "$target" != backend ]] && frontend
[[ "$target" != frontend ]] && backend

echo
if ((${#failed[@]})); then
  printf 'FAILED: %s\n' "${failed[@]}"
  exit 1
fi
echo "All checks passed ($target)."
