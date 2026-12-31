#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ ${AF_LOCAL_DOCKER:-} == 1 ]]; then
  [[ $(uname -s) == Linux && -S /var/run/docker.sock ]]
else
  [[ $(printf %s "${CODESPACE_NAME:-}" | sha256sum | cut -d' ' -f1) == 23c0ac4f78baa827e9e26a6b82409b8a091d123a26c711f3f1b75d05480cde8f ]]
fi
[[ $ARENA_ID =~ ^af-[a-f0-9-]{36}$ && $PWD == /tmp/"$ARENA_ID" ]]
[[ $(docker context show) == default && -z ${DOCKER_HOST:-} ]] || { echo FAILED context; exit 1; }
export COMPOSE_DISABLE_ENV_FILE=1 ARENA_IMAGE=aftermath-arena:"$ARENA_ID"
unset COMPOSE_FILE COMPOSE_PROFILES COMPOSE_ENV_FILES
export npm_config_cache="$PWD/.npm" npm_config_registry=https://registry.npmjs.org/
compose(){ timeout 120 docker compose --env-file /dev/null -p "$ARENA_ID" -f isolated.yml "$@"; }
# SSH can be ready before the daemon. Retry only this read, never a trial.
for attempt in {1..12}; do
  if timeout 5 docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
    echo "DOCKER ready attempt=$attempt"
    break
  fi
  if [[ $attempt == 12 ]]; then echo FAILED docker-unavailable; exit 1; fi
  sleep 3
done
empty(){
  local type items flags
  for type in container network volume; do
    flags=-q
    if [[ $type == container ]]; then flags=-aq; fi
    items=$(timeout 20 docker "$type" ls "$flags" --filter "label=com.docker.compose.project=$ARENA_ID") || {
      echo "FAILED inspect-$type"
      return 2
    }
    [[ -z "$items" ]] || return 1
  done
}
if [[ -n ${3:-} ]]; then
  prior=$3
  [[ $prior =~ ^af-[a-f0-9-]{36}$ && $prior != "$ARENA_ID" ]] || { echo FAILED previous-id; exit 1; }
  ARENA_ID="$prior" empty || { if [[ $? == 1 ]]; then echo FAILED prior-resources; fi; exit 1; }
  found=$(timeout 20 docker image ls -q "aftermath-arena:$prior") || { echo FAILED prior-inspect; exit 1; }
  [[ -z "$found" ]] || { echo FAILED prior-image; exit 1; }
  [[ ! -e /tmp/$prior && ! -L /tmp/$prior ]] || { echo FAILED prior-staging; exit 1; }
  echo PRIOR_EMPTY
fi
empty || { if [[ $? == 1 ]]; then echo FAILED project-not-empty; fi; exit 1; }
if docker image inspect "$ARENA_IMAGE" >/dev/null 2>&1; then exit 1; fi
stage=versions
cleanup(){
  local rc=$?
  trap - EXIT
  set +e
  if [[ $rc != 0 ]]; then
    echo "FAILED $stage exit=$rc"
    grep -Eo '(ERR_[A-Z_]+|EAI_AGAIN|ENOTFOUND|ECONNRESET|ETIMEDOUT|E[0-9]{3}|[a-zA-Z.-]+\.mjs:[0-9]+:[0-9]+|manifest unknown|no space left on device|too many requests|command not found)' session.log | tail -8
  fi
  compose unpause redis >>session.log 2>&1 || true
  compose down --volumes --timeout 5 >>session.log 2>&1 || rc=1
  if docker image inspect "$ARENA_IMAGE" >/dev/null 2>&1; then
    timeout 45 docker image rm "$ARENA_IMAGE" >>session.log 2>&1 || rc=1
  fi
  if empty; then echo "RESIDUAL 0"; else rc=1; fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' TERM INT
docker version --format 'DOCKER {{.Server.Version}}'
docker compose version
node --version
npm --version
stage=install
timeout 300 npm ci --ignore-scripts --no-audit --no-fund >session.log 2>&1
stage=kit
node --test *.test.mjs >>session.log 2>&1
stage=build
chmod 644 routes.yml api/*.js api/*.json
timeout 300 docker build -t "$ARENA_IMAGE" api >>session.log 2>&1
stage=launch
compose up -d --wait --wait-timeout 70 >>session.log 2>&1
compose images -q
stage=trial
case "$1" in
  feasibility) timeout 180 node feasibility.mjs 2>>session.log ;;
  tournament) timeout 690 node tournament.mjs 2>>session.log ;;
  compare) timeout 180 node compare.mjs "$2" 2>>session.log ;;
  *) exit 2 ;;
esac
