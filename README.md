# DROOG.SIGNAL

Интерактивная 3D-презентация студии **DROOG.DIGITAL** для веб-разработчиков и бизнеса.

- **Frontend:** Three.js (WebGL), GSAP, кастомные GLSL-шейдеры, частицы-«небула», параллакс, реакция 3D-объекта на курсор.
- **Темы:** Cyberpunk / Space / Minimal — переключаются без перезагрузки.
- **Backend:** FastAPI + SQLite — анонимная статистика (события, тема, разрешение, язык; без персональных данных).

## Живая ссылка (GitHub Pages)

https://droogdkpw-commits.github.io/droog-signal/

> На Pages сервер не запущен — аналитика молча отключается. Полная связка (клиент + API) работает при собственном развёртывании.

## Структура

```
droog-signal/
├── client/                 # статический 3D-лендинг
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── main.js         # точка входа, RAF, FPS
│       ├── scene.js        # Three.js: частицы, объект, параллакс
│       ├── shader_engine.js# GLSL-шейдеры (шум, мерцание)
│       ├── ui_controller.js# темы, курсор, GSAP-интро
│       └── analytics.js    # анонимные события
├── server/                 # FastAPI + SQLite
│   ├── main.py
│   └── requirements.txt
├── docs/
│   ├── README.md
│   └── deploy.sh
└── index.html              # редирект на client/ для GitHub Pages
```

## Локальный запуск (клиент без сервера)

```bash
cd client
python -m http.server 8080
# открыть http://localhost:8080
```

## Запуск с бэкендом (клиент + аналитика)

```bash
bash docs/deploy.sh
# открыть http://localhost:8000
```

Сервер отдаёт и статику (`client/`), и API:
- `POST /api/stats` — записать анонимное событие;
- `GET /api/stats` — сводка по событиям;
- `GET /health` — проверка живости.

## Настройка endpoint аналитики

В `client/index.html` есть конфиг:

```html
<script>window.__SIGNAL_CONFIG__ = { api: "https://localhost:8000" };</script>
```

Замените `api` на адрес вашего развёрнутого сервера.

---

**Разработано в цифровой мастерской DROOG.DIGITAL**
Портфолио: https://droogdkpw-commits.github.io/my-portfolio/
GitHub: https://github.com/droogdkpw-commits
