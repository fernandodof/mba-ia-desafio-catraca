#!/usr/bin/env bash
# Derruba tudo deste checkout. O banco fica no volume; --volumes apaga.
set -euo pipefail
source "$(dirname "$0")/env.sh"

docker compose down --remove-orphans "$@"
