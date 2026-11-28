"""
DROOG.SIGNAL — сервер сбора анонимной статистики (FastAPI + SQLite).

Собирает только обезличенные события (открытие страницы, смену темы,
технические метрики вроде разрешения экрана и языка). Персональных данных
не принимает и не хранит.

Запуск:
    uvicorn main:app --app-dir server --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

# База данных рядом с этим файлом
DB_PATH = Path(__file__).resolve().parent / "stats.db"

app = FastAPI(title="DROOG.SIGNAL API", version="1.0.0")

# Разрешаем кросс-доменные запросы (клиент может быть на GitHub Pages)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _db() -> sqlite3.Connection:
    """Открывает соединение и гарантирует наличие схемы."""
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS events (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            event      TEXT NOT NULL,
            data       TEXT NOT NULL DEFAULT '{}',
            meta       TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    return conn


@app.post("/api/stats")
async def record_event(request: Request):
    """Принимает анонимное событие от клиента."""
    try:
        body = await request.json()
    except Exception:
        body = {}

    event = str(body.get("event", "unknown"))[:80]
    data = json.dumps(body.get("data", {}), ensure_ascii=False)[:2000]
    meta = json.dumps(body.get("meta", {}), ensure_ascii=False)[:2000]
    created_at = datetime.now(timezone.utc).isoformat()

    conn = _db()
    conn.execute(
        "INSERT INTO events (event, data, meta, created_at) VALUES (?, ?, ?, ?)",
        (event, data, meta, created_at),
    )
    conn.commit()
    conn.close()
    return JSONResponse({"ok": True})


@app.get("/api/stats")
def stats_summary():
    """Возвращает сводку: сколько событий каждого типа накоплено."""
    conn = _db()
    rows = conn.execute(
        "SELECT event, COUNT(*) AS n FROM events GROUP BY event ORDER BY n DESC"
    ).fetchall()
    total = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
    conn.close()
    return {
        "total": total,
        "by_event": {e: n for e, n in rows},
    }


@app.get("/health")
def health():
    return {"status": "ok", "name": "droog-signal"}


# Раздаём статический клиент (если папка client/ существует).
# Регистрируем ПОСЛЕ API-маршрутов, чтобы /api/* не перехватывался.
CLIENT_DIR = Path(__file__).resolve().parent.parent / "client"
if CLIENT_DIR.exists():
    app.mount("/", StaticFiles(directory=str(CLIENT_DIR), html=True), name="client")
