#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$root"
python -m uvicorn api.main:app --reload --port 8000 &
api_pid=$!

cd "$root/frontend"
npm run dev &
frontend_pid=$!

cleanup() {
  kill "$api_pid" "$frontend_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

printf 'EARLIER is starting:\n'
printf '  Homepage:     http://localhost:5173/\n'
printf '  Application:  http://localhost:5173/app\n'
printf '  API docs:     http://localhost:8000/docs\n'

wait
