#!/usr/bin/env bash
# Tipos, lint e testes em containers, com Postgres descartável.
set -euo pipefail
source "$(dirname "$0")/env.sh"

compose=(docker compose --project-name "$COMPOSE_PROJECT_NAME-gates" --file compose.gates.yaml)
trap '"${compose[@]}" down --volumes --remove-orphans' EXIT

"${compose[@]}" build gates
"${compose[@]}" run --rm gates
