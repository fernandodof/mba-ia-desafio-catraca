#!/usr/bin/env bash
# Constrói, sobe e espera o produto ficar saudável.
set -euo pipefail
source "$(dirname "$0")/env.sh"

if ! docker compose up --detach --build --wait; then
  docker compose logs --tail 50 >&2
  exit 1
fi
echo "Catraca no ar: http://localhost:$WEB_PORT"
