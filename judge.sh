#!/usr/bin/env bash
# Linux host with Node 24, npm, Git and a local Docker Engine with Compose.
set -euo pipefail
cd -- "$(dirname -- "$0")"
case "${1:-live}" in
  lab) [[ $# -ge 2 && $# -le 9 ]] || exit 2 ;;
  interactive) [[ $# -ge 2 && $# -le 5 ]] || exit 2 ;;
  capacity) [[ $# == 1 ]] || exit 2 ;;
  rescue) [[ $# == 2 ]] || exit 2 ;;
  live) [[ $# -le 1 ]] || exit 2 ;;
  tournament) [[ $# == 1 || ( $# == 3 && $2 == --policy ) ]] || exit 2 ;;
  compare) [[ $# == 2 && $2 =~ ^(1[7-9]|2[0-9]|3[0-2])$ ]] || exit 2 ;;
  *) echo 'Usage: bash judge.sh [live | lab TASK [--agents NAMES] [--trials N] [--policy FILE] [--fallback] | interactive TASK [--matrix] [--policy file.cjs] | capacity | rescue redis,api,proxy | compare 17..32 | tournament [--policy file.cjs]]' >&2; exit 2 ;;
esac
[[ $(uname -s) == Linux && -t 0 && -t 1 ]] || { echo 'Use an interactive Linux terminal.' >&2; exit 1; }
git rev-parse --verify HEAD
node -e "if (+process.versions.node.split('.')[0]<24) throw Error('Node 24 or newer required')"
[[ -S /var/run/docker.sock && -z ${DOCKER_HOST:-} && $(docker context show) == default ]] ||
  { echo 'Requires the local default Docker Engine socket.' >&2; exit 1; }
docker version --format 'Docker {{.Server.Version}}'
env -i PATH="$PATH" HOME=/nonexistent docker compose version || { echo "Install Compose system-wide." >&2; exit 1; }
env -i PATH="$PATH" HOME=/nonexistent docker buildx version || { echo "Install Buildx system-wide." >&2; exit 1; }
git diff --quiet HEAD -- arena src scripts web package.json pnpm-lock.yaml judge.sh ||
  { echo 'The reviewed source differs from HEAD. Use a clean checkout.' >&2; exit 1; }
export CI=true npm_config_cache="$PWD/npm-cache" npm_config_registry=https://registry.npmjs.org/
export npm_config_ignore_scripts=true
echo "Preparing the operator from the committed lockfile…"
npm exec --yes --package=pnpm@11.25.0 -- pnpm install --frozen-lockfile --ignore-scripts --store-dir "$PWD/.pnpm-store"
# run.sh installs and tests ALK from the staged lockfile once, after approval.
echo "Building the operator…"
npm run build
case "${1:-live}" in
  live) exec node scripts/track05-live.mjs ;;
  compare) exec node arena/operator.mjs compare "$2" ;;
  tournament|rescue|capacity|interactive|lab) exec node arena/operator.mjs "$@" ;;
esac
