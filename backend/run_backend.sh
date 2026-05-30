#!/usr/bin/env bash
set -euo pipefail
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -r "$(dirname "$0")/requirements.txt"
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
