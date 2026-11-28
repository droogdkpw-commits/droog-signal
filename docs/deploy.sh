#!/usr/bin/env bash
# ============================================================
# DROOG.SIGNAL — скрипт развёртывания (клиент + FastAPI-сервер)
# Запуск:  bash docs/deploy.sh
# ============================================================
set -euo pipefail

# Переходим в корень репозитория (на один уровень выше docs/)
cd "$(dirname "$0")/.."

echo "[1/3] Создаю виртуальное окружение…"
python3 -m venv .venv

echo "[2/3] Устанавливаю зависимости…"
source .venv/bin/activate
pip install --upgrade pip >/dev/null
pip install -r server/requirements.txt

echo "[3/3] Запускаю сервер…"
echo "  Сайт:  http://localhost:8000"
echo "  API:   http://localhost:8000/api/stats"
uvicorn main:app --app-dir server --host 0.0.0.0 --port 8000
