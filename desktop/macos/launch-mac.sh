#!/usr/bin/env bash
# Zero-install macOS launcher for the Torabo translucent click-through HUD.
# Starts a localhost-only loopback server when running from a cloned repo,
# or falls back to GitHub Pages if python3 is unavailable.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
FALLBACK_URL="https://allen880117.github.io/torabo-zhuyin-trainer/hud.html?native=1"

PORT_FILE=""
SERVER_PID=""
CONTROL_PORT_FILE="${TORABO_HUD_PORT_FILE:-${HOME}/.torabo_hud_port}"

cleanup() {
  if [[ -n "${SERVER_PID}" ]]; then
    kill "${SERVER_PID}" 2>/dev/null || true
  fi
  if [[ -n "${PORT_FILE}" && -f "${PORT_FILE}" ]]; then
    rm -f "${PORT_FILE}"
  fi
  if [[ -f "${CONTROL_PORT_FILE}" ]]; then
    rm -f "${CONTROL_PORT_FILE}"
  fi
}
trap cleanup EXIT INT TERM

HUD_URL="${FALLBACK_URL}"

# Start local loopback static + SSE server when running from a repo checkout.
if [[ -f "${REPO_ROOT}/hud.html" && -f "${REPO_ROOT}/desktop/local_server.py" ]] && command -v python3 >/dev/null 2>&1; then
  PORT_FILE="$(mktemp)"
  python3 "${REPO_ROOT}/desktop/local_server.py" --root "${REPO_ROOT}" --port 0 --port-file "${PORT_FILE}" >/dev/null 2>&1 &
  SERVER_PID="$!"

  # Wait briefly for the loopback server to write its ephemeral port.
  for _ in $(seq 1 40); do
    if [[ -s "${PORT_FILE}" ]]; then
      break
    fi
    sleep 0.05
  done

  if [[ -s "${PORT_FILE}" ]]; then
    BOUND_PORT="$(tr -d '[:space:]' < "${PORT_FILE}")"
    printf '%s\n' "${BOUND_PORT}" > "${CONTROL_PORT_FILE}"
    HUD_URL="http://127.0.0.1:${BOUND_PORT}/hud.html?native=1&events=1"
  fi
fi

/usr/bin/osascript -l JavaScript "${SCRIPT_DIR}/torabo-hud.js" "${HUD_URL}"
