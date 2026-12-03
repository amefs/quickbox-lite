#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Run this preparation helper in the CI runner environment}"
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$repo"

wait_pair() {
  local status=0
  wait "$1" || status=$?
  wait "$2" || status=$?
  return "$status"
}

install_e2e_browser() {
  local browsers=("$@")
  npm ci --no-audit --no-fund --prefix e2e
  if [[ "${QUICKBOX_PLAYWRIGHT_CACHE_HIT:-}" == 'true' ]]; then
    (cd e2e && npx --no-install playwright install-deps "${browsers[@]}")
  else
    (cd e2e && npx --no-install playwright install --with-deps "${browsers[@]}")
  fi
}

case "${1:-}" in
panel)
  npm ci --no-audit --no-fund --prefix setup/dashboard/ws &
  ws_pid=$!
  install_e2e_browser chromium &
  e2e_pid=$!
  wait_pair "$ws_pid" "$e2e_pid"
  ;;
linux)
  docker load -i "$RUNNER_TEMP/deployment-image.tar.gz"
  bash tests/deployment/run-linux.sh --start
  ;;
systemd)
  sudo apt-get update
  sudo apt-get install -y nginx sudo openssl rsync curl python3 procps util-linux iproute2
  sudo ln -sf "$(command -v node)" /usr/bin/node
  : "${npm_config_cache:?Set the shared offline cache path}"
  mkdir -p "$(dirname "$npm_config_cache")"
  tar -xzf "$RUNNER_TEMP/systemd-inputs.tar.gz" -C "$(dirname "$npm_config_cache")"
  npm ci --offline --no-audit --no-fund --prefix tests/deployment
  rm -rf setup/dashboard/ws/dist
  cp -a "$(dirname "$npm_config_cache")/dist" setup/dashboard/ws/dist
  ;;
authentication)
  (
    docker load -i "$RUNNER_TEMP/deployment-image.tar.gz"
    bash tests/deployment/run-auth.sh --prepare
  ) &
  docker_pid=$!
  install_e2e_browser chromium webkit &
  e2e_pid=$!
  wait_pair "$docker_pid" "$e2e_pid"
  ;;
*) echo 'Supply an environment: panel, linux, systemd or authentication.' >&2; exit 2 ;;
esac
