#!/usr/bin/env bash
# Invoke only inside the authorized Codespace after external approval validation.
# CWD is a fresh plan-owned staging directory, never the backing repository.
set -euo pipefail
umask 077
[[ $(printf %s "${CODESPACE_NAME:-}" | sha256sum) == "23c0ac4f78baa827e9e26a6b82409b8a091d123a26c711f3f1b75d05480cde8f  -" ]]
[[ $# == 2 && $1 =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ && $2 =~ ^[0-9a-f]{64}$ ]]
[[ -d api && ! -L api ]]
mkdir "m6-$1"
for file in package.json package-lock.json server.js redis-client.js; do
  [[ -f api/$file && ! -L api/$file ]]
  cp "api/$file" "m6-$1/$file"
done
cd "m6-$1"
echo "$2  package-lock.json" | sha256sum -c -
sha256sum package*.json *.js > inputs.sha256
export COMPOSE_DISABLE_ENV_FILE=1
unset COMPOSE_FILE COMPOSE_PROFILES COMPOSE_ENV_FILES
[[ $(docker context show) == default && -z ${DOCKER_HOST:-} ]]
docker version --format '{{.Server.Version}}'
docker compose version
cat > Dockerfile <<'DOCKER'
FROM node:20-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY redis-client.js server.js ./
USER node
CMD ["node","server.js"]
DOCKER
cat > routes.yml <<'ROUTES'
http:
  routers:
    api:
      rule: "PathPrefix(`/`)"
      service: api
  services:
    api:
      loadBalancer:
        servers:
          - url: http://api:3000
ROUTES
cat > isolated.yml <<'COMPOSE'
x-common: &common
  cap_drop: [ALL]
  security_opt: ["no-new-privileges:true"]
  read_only: true
  cpus: 0.50
  mem_limit: 192m
  pids_limit: 64
  logging:
    driver: json-file
    options: {max-size: "1m", max-file: "1"}
services:
  api:
    <<: *common
    image: ${M6_IMAGE:?}
    pull_policy: never
    environment: {NODE_ENV: production}
    depends_on:
      redis: {condition: service_healthy}
  proxy:
    <<: *common
    image: traefik:v2.10
    user: "65534:65534"
    command: ["--entrypoints.web.address=:8000", "--providers.file.filename=/routes.yml", "--providers.file.watch=false", "--global.checknewversion=false"]
    volumes: ["./routes.yml:/routes.yml:ro"]
  redis:
    <<: *common
    image: redis:7-bookworm
    user: redis
    tmpfs: ["/data:size=32m,mode=1777"]
    command: ["redis-server", "--save", "", "--appendonly", "no", "--maxmemory", "16mb", "--maxmemory-policy", "noeviction"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 2s
      timeout: 2s
      retries: 10
networks:
  default: {internal: true}
COMPOSE
chmod 644 routes.yml server.js redis-client.js package*.json
cat > probe.js <<'NODE'
const [phase, value] = process.argv.slice(2);
async function request(path, status, check, body) {
  const start = Date.now();
  let result;
  try {
    result = await fetch('http://proxy:8000' + path, {
      signal: AbortSignal.timeout(3500),
      ...(body ? {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})
    });
  } catch (error) {
    console.log(JSON.stringify({phase,path,elapsedMs:Date.now()-start,error:error.name}));
    if (status === null && error.name === 'TimeoutError') return;
    throw error;
  }
  const data = await result.json();
  console.log(JSON.stringify({phase,path,elapsedMs:Date.now()-start,status:result.status,data}));
  if (result.status !== status || !check(data)) throw Error('unexpected observation');
}
async function main() {
  await request('/health',200,x=>x.status==='OK');
  if (phase === 'outage') return request('/get/m6',null);
  await request('/get/m6',404,x=>x.error==='Key "m6" not found.');
  await request('/set',200,x=>x.status==='Key "m6" set successfully!',{key:'m6',value});
  await request('/get/m6',200,x=>x.key==='m6' && x.value===value);
}
main().catch(error=>{ console.error(error.message);process.exitCode=1; });
NODE

export M6_IMAGE="aftermath-m6:$1"
if docker image inspect "$M6_IMAGE" >/dev/null 2>&1; then exit 1; fi
printf '%s\n' '*' '!package.json' '!package-lock.json' '!redis-client.js' '!server.js' > .dockerignore
timeout 300 docker build --tag "$M6_IMAGE" . > build.log 2>&1
active=''
compose() { timeout 90 docker compose --env-file /dev/null -f isolated.yml -p "$active" "$@"; }
empty_project() {
  local selector="label=com.docker.compose.project=$1" items
  items=$(timeout 15 docker ps -aq --filter "$selector") || return 1
  [[ -z $items ]] || return 1
  items=$(timeout 15 docker network ls -q --filter "$selector") || return 1
  [[ -z $items ]] || return 1
  items=$(timeout 15 docker volume ls -q --filter "$selector") || return 1
  [[ -z $items ]]
}
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -n $active ]]; then
    compose logs --no-color --tail 100 > "$active.failure.log" 2>&1 || status=1
    compose down -v --timeout 8 || status=1
    empty_project "$active" || status=1
  fi
  timeout 30 docker image rm "$M6_IMAGE" || status=1
  echo "cleanup_exit=$status"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
probe() { compose exec -T api node - "$1" "$active-$1" < probe.js; }
for index in 1 2 3; do
  project="m6-$(cat /proc/sys/kernel/random/uuid)"
  empty_project "$project"
  active=$project
  echo "run=$index id=$active"
  {
    date -u
    echo 'prediction=healthy GET 200, redis offline GET timeout, recovered GET 200'
    compose up -d --wait --wait-timeout 45
    compose images
    docker image inspect --format "{{.Id}} {{json .RepoDigests}}" redis:7-bookworm traefik:v2.10 "$M6_IMAGE"
    ids=$(compose ps -q)
    [[ -n $ids ]]
    timeout 15 docker stats --no-stream $ids
    compose ps -a
    [[ $(compose exec -T redis redis-cli DBSIZE) == 0 ]]
    sleep 3
    probe baseline
    compose stop -t 5 redis
    compose ps -a
    [[ $(compose ps -a --status exited --services redis) == redis ]]
    probe outage
    compose start redis
    sleep 5
    probe recovery
    compose ps -a
    compose logs --no-color --tail 100
    compose down -v --timeout 8
    empty_project "$active"
    echo "run=$index id=$active comparison=CONFIRMED residual_resources=0"
  } >> "$project.log" 2>&1
  active=''
  sha256sum "$project.log"
done
