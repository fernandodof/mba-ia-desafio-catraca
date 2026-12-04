# Carregado pelos outros scripts: isola nome do projeto Compose e porta por checkout.
if [ -z "${BASH_SOURCE:-}" ]; then
  echo "scripts/env.sh só funciona no bash: bash -c '. scripts/env.sh && ...'" >&2
  return 1
fi
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

hash=$(pwd -P | cksum | cut -d' ' -f1)
export COMPOSE_PROJECT_NAME="catraca-$hash"

# Worktree ligado: o diretório Git próprio difere do comum.
if [ "$(git rev-parse --git-dir 2>/dev/null)" != "$(git rev-parse --git-common-dir 2>/dev/null)" ]; then
  default_port=$((20000 + hash % 10000))
else
  default_port=3000
fi
export WEB_PORT="${WEB_PORT:-$default_port}"
