#!/usr/bin/env bash
# Ostrata CRM OS installer wrapper.
# Prefers a local Node.js 18+ binary; otherwise runs the wizard in node:22-bookworm-slim
# with the repo mounted and the Docker socket available for Compose.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
  if [[ "${NODE_MAJOR}" =~ ^[0-9]+$ ]] && (( NODE_MAJOR >= 18 )); then
    exec node scripts/install.mjs "$@"
  fi
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "error: Node.js 18+ or Docker is required to run the installer." >&2
  exit 1
fi

exec docker run --rm -it \
  -v "$PWD":/work \
  -w /work \
  -v /var/run/docker.sock:/var/run/docker.sock \
  node:22-bookworm-slim \
  node scripts/install.mjs "$@"
