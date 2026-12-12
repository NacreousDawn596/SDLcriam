<div align="center">

# SDL — Suiveur de Ligne

**A real-time competition control system for line-following robot challenges.**

One runner at a time. A randomized queue. Live judging. A shared scoreboard.

[![CI](https://github.com/NacreousDawn596/SDLcriam/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/NacreousDawn596/SDLcriam/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-15.1-111827?logo=nextdotjs)
![React](https://img.shields.io/badge/React-18-149eca?logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi)
![Python](https://img.shields.io/badge/Python-3.12-3776ab?logo=python)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ed?logo=docker)

</div>

---

## Overview

SDL is the control dashboard for a line-following robot competition. It coordinates the running order, displays the active attempt to spectators, lets the jury validate course phases and register penalties, and keeps the standings up to date.

The current competition flow is built around a **single active runner**. Teams are added to a roster, assigned a position through a random draw, and called to the track in queue order. The jury and projector screens share the same server-side run state, so scores and timer updates stay consistent across devices.

The application is designed to run on a local network during an event, with the operator dashboard on a laptop, the projector view on a large display, and the jury controls on phones.

## Features

- **Team roster and random draw** — register teams and use the draw wheel to append a random, unique team to the running queue.
- **Single-runner queue** — start the first waiting team, skip a waiting entry when necessary, and preserve the original queue positions.
- **Live projector screen** — show the active team, total timer, phase countdown, score, queue and recent scoring events.
- **Jury controls** — validate five phases in order, award the obstacle bonus, and record interventions.
- **Phase timing rules** — apply one time penalty per phase and hold that phase timer at zero until the jury validates it.
- **Run controls** — pause, resume and finish an attempt, with a hard ten-minute maximum.
- **Live leaderboard** — rank every registered team, including teams that have not started, and refresh standings automatically.
- **Persistent results** — store the queue, runs, score events and competition settings in SQLite.
- **Live synchronization** — WebSocket broadcasts are backed up by regular state refreshes, so screens can recover after a connection drops.

## Screens

| Route | Screen | What it is for |
|---|---|---|
| `/` | Control hub | Main navigation and access to each competition screen. |
| `/roulette` | Queue & Draw | Add teams, spin the draw wheel, inspect the queue and configure scoring values. |
| `/timer` | Projector | Large-format view of the active runner, elapsed time, phase clock, score and queue. |
| `/jury` | Jury | Mobile-friendly controls for phase validation, obstacle rewards, interventions and run management. |
| `/leaderboard` | Leaderboard | Live standings, top-three podium and full team ranking. |
| `/bracket` | Legacy redirect | Redirects to `/roulette`; the current SDL workflow does not use the old bracket screen. |

## Competition flow

### 1. Prepare the roster

Open **Queue & Draw** and add the participating teams. Team names must be unique (case-insensitive) and contain between 1 and 100 characters.

Teams are stored in the existing `teams` table. A team can be assigned to the SDL queue only once.

### 2. Draw the running order

Each spin randomly selects one team that has not yet been assigned a queue position. The selected team is appended to the end of the queue.

- Existing queue positions do not change after a new draw.
- Teams added later remain eligible for a later draw.
- The next runner is the first queue entry whose status is `waiting`.
- A waiting entry can be marked as `skipped`. It remains visible in the queue history and is not deleted.

### 3. Start and control an attempt

Use **Start next** to start the first waiting team. Only one attempt can be active at a time.

The jury can pause and resume the active attempt. When the attempt is completed, its final result remains selected on the projector and jury screens. The operator must explicitly release it with **Next run** before another team can start.

An attempt also ends automatically when it reaches the ten-minute maximum. Its status is then recorded as `time_limit`, and the final result remains selected until it is released.

### 4. Judge the run

The jury validates phases in this order:

`A → B → C → D → E`

A phase cannot be validated twice, and a later phase cannot be validated before the previous one. The obstacle bonus can be awarded once per attempt. Interventions can be recorded multiple times.

Jury actions are accepted only while the chronometer is running.

### 5. Follow the standings

The leaderboard includes every registered team. Teams without a run appear with zero points and a `NOT STARTED` status.

Standings are ordered by:

1. Total score, highest first.
2. Number of validated phases, highest first, when scores are tied.
3. Elapsed run time, shortest first, when score and phase count are tied.
4. Team name alphabetically as the final deterministic tie-break.

The page refreshes the leaderboard every three seconds.

## Scoring rules

The following values are the default settings for a new competition. The intervention penalty, phase points, phase time limit, phase time penalty and obstacle reward can be changed from Queue & Draw.

| Action | Default score | Rule |
|---|---:|---|
| Validate Phase A | +100 | Must be the next phase. Once per run. |
| Validate Phase B | +100 | Must be the next phase. Once per run. |
| Validate Phase C | +100 | Must be the next phase. Once per run. |
| Validate Phase D | +100 | Must be the next phase. Once per run. |
| Validate Phase E | +100 | Must be the next phase. Once per run. |
| Complete obstacle | +50 | Can be recorded once per run. |
| Jury intervention | −5 | Can be recorded repeatedly. |
| Exceed a phase time target | −30 | One deduction per phase. |

**Maximum score before penalties: 550 points** — five phases worth 100 points each, plus the 50-point obstacle reward.

### Phase countdown

Each phase has its own 90-second countdown by default.

1. The countdown starts when the run begins, or when the preceding phase is validated.
2. When the phase reaches its time limit, the backend records one `−30` time-penalty event for that phase.
3. The phase clock then stays at **00:00**. It does not restart and the penalty is not repeated while the jury is still on that phase.
4. When the jury validates the phase, the next phase starts with a fresh 90-second countdown.

The penalty is persisted as a score event and protected against duplicate recording when multiple screens request state at nearly the same time.

### Overall attempt limit

The maximum attempt duration is **10 minutes** by default. When the limit is reached, the backend stops the chronometer and changes the run status to `time_limit`. The final score and event history remain available until the operator selects **Next run**.

## Interface and visual system

The current interface uses a dark navy foundation with cool blue highlights and restrained purple accents.

| Token | Value |
|---|---|
| Background | `#071426` |
| Surface | `#0B1C33` |
| Raised surface | `#102744` |
| Navy | `#0A1B31` |
| Light navy | `#15385C` |
| Technical blue | `#4B9BD8` |
| Purple accent | `#8B78EF` |
| Bright purple | `#B2A7FF` |

The interface uses **Space Grotesk** for display typography and **JetBrains Mono** for timer-like and technical labels. The projector view prioritizes legibility at a distance, while the jury view uses large touch targets and a compact mobile layout.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15 App Router, React 18, TypeScript |
| Styling and motion | Tailwind CSS, custom CSS, Framer Motion |
| Backend API | FastAPI, Pydantic |
| Persistence | SQLAlchemy 2, SQLite |
| Live communication | WebSockets with periodic HTTP state refresh |
| Runtime | Docker, Docker Compose |
| CI | GitHub Actions |

## Architecture

The frontend and backend are separate internal services, exposed through a single Nginx gateway on port **5070**. Browser requests to `/api/*` and `/ws` are proxied to FastAPI; all other paths are served by Next.js.

```text
┌────────────────────────────────────────────────────────────┐
│                       Browser clients                      │
│                                                            │
│   Control hub     Queue & Draw     Projector     Jury      │
│        │                │              │           │        │
│        └────────────────┴──────────────┴───────────┘        │
│                         │                                  │
│                  HTTP + WebSocket                          │
└─────────────────────────┬──────────────────────────────────┘
                          │
                          ▼
┌────────────────────────────────────────────────────────────┐
│                    FastAPI backend                          │
│                                                            │
│   SDL API routes     Scoring rules     WebSocket manager   │
│          │                 │                   │            │
│          └─────────────────┴───────────────────┘            │
│                            │                               │
│                            ▼                               │
│                    SQLAlchemy / SQLite                     │
└────────────────────────────────────────────────────────────┘
```

### Frontend

The Next.js application contains the competition screens and shared client-side API helpers. The main state hook refreshes the server state periodically and also refreshes after WebSocket messages. The leaderboard independently polls its endpoint every three seconds.

### Backend

FastAPI owns the competition rules and is the source of truth for the run timer, queue state and score. The backend validates phase order, prevents duplicate phase and obstacle rewards, records score events, applies time penalties and enforces the overall attempt limit.

### Persistence

SQLite stores the competition data. The original `teams` table is reused, while the current SDL workflow stores its data in dedicated tables:

- `sdl_queue_entries` — queue position and queue status.
- `sdl_runs` — attempt status and elapsed time.
- `sdl_score_events` — rewards, penalties and event metadata.
- `sdl_settings` — scoring values and time limits.
- `sdl_state` — currently selected run.
- `sdl_phase_penalty_markers` — one-time phase penalty protection.

The Docker Compose configuration stores the SQLite database in the named `sdl_data` volume mounted at `/data`.

## Getting started

### Requirements

For the Docker setup:

- Docker Engine
- Docker Compose v2 (the `docker compose` command)

For development without Docker:

- Python 3.12
- Node.js 20
- npm

### Run with Docker Compose

From the repository root:

```bash
git clone https://github.com/NacreousDawn596/SDLcriam.git
cd SDLcriam

docker compose up --build -d
```

Open the application and API documentation:

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend health check | http://localhost:8000/health |
| Interactive API docs | http://localhost:8000/docs |
| Alternative API docs | http://localhost:8000/redoc |
| OpenAPI schema | http://localhost:8000/openapi.json |

The database is persisted in the `sdl_data` Docker volume. Stopping or recreating the containers does not remove that volume.

Useful commands:

```bash
# View service status
docker compose ps

# Follow logs
docker compose logs -f

# Stop containers (keeps competition data)
docker compose down

# Stop containers and DELETE the database volume
docker compose down -v
```

> **Data warning:** `docker compose down -v` removes the named database volume and therefore deletes the persisted competition data. Do not use it when you need to keep the roster, queue or results.

### Run locally without Docker

Open two terminals from the repository root.

**Terminal 1 — backend**

```bash
cd backend

python3.12 -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

On Windows PowerShell, activate the virtual environment with:

```powershell
.venv\Scripts\Activate.ps1
```

The backend uses `DATABASE_URL` when it is set. Without it, SQLAlchemy defaults to a local SQLite file named `tournament.db` in the backend working directory.

**Terminal 2 — frontend**

```bash
cd frontend

cp .env.local.example .env.local
npm ci
npm run dev
```

The example environment file contains:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Open http://localhost:3000.

Set `NEXT_PUBLIC_API_URL` to the backend URL that the **user's browser** can reach. The WebSocket URL is derived from the same value, using `ws://` or `wss://` as appropriate. For production builds, configure this public variable before building the frontend because Next.js inlines `NEXT_PUBLIC_*` values into the client bundle.

### Initial team data

The normal application flow starts with an empty SDL roster. Add teams from **Queue & Draw**.

A helper script is available for loading the repository's 16 example teams:

```bash
# Run from the backend directory with the intended database configured.
python seed.py
```

> **Destructive operation:** `backend/seed.py` clears the existing team, bracket and SDL competition records before inserting the example teams. Run it only against a fresh database or when you intentionally want to reset the competition. It is not required for normal startup.

## API reference

The SDL API is mounted at:

```text
/api/sdl
```

All request and response bodies use JSON.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/sdl/state` | Retrieve teams, queue, selected run, recent runs and current settings. |
| `POST` | `/api/sdl/teams` | Add a team. Body: `{"name":"TrackLab"}`. |
| `PATCH` | `/api/sdl/teams/{team_id}` | Rename a team. Body: `{"name":"New name"}`. |
| `POST` | `/api/sdl/queue/draw` | Randomly draw and append an eligible team. |
| `POST` | `/api/sdl/queue/{entry_id}/skip` | Mark a waiting queue entry as skipped. |
| `POST` | `/api/sdl/runs/start-next` | Start the first waiting team. |
| `POST` | `/api/sdl/runs/next` | Release the completed or timed-out result so the next run can start. |
| `POST` | `/api/sdl/runs/{run_id}/pause` | Pause the active chronometer. |
| `POST` | `/api/sdl/runs/{run_id}/resume` | Resume the active chronometer. |
| `POST` | `/api/sdl/runs/{run_id}/finish` | Finish the current attempt and preserve its result. |
| `POST` | `/api/sdl/runs/{run_id}/actions` | Record a phase, obstacle reward or intervention. |
| `PUT` | `/api/sdl/settings` | Update supported scoring settings. |
| `GET` | `/api/sdl/leaderboard` | Return all teams with live standings and rank. |

### Score action values

The `action_type` field accepts:

- `phase_a`
- `phase_b`
- `phase_c`
- `phase_d`
- `phase_e`
- `obstacle`
- `intervention`

Example — validate Phase A:

```bash
curl -X POST http://localhost:8000/api/sdl/runs/1/actions \
  -H "Content-Type: application/json" \
  -d '{"action_type":"phase_a","source":"jury"}'
```

### Update scoring settings

Only the fields supplied in the request are changed. Supported fields:

| Field | Default | Accepted range |
|---|---:|---:|
| `phase_points` | 100 | 0–10,000 |
| `phase_time_limit_seconds` | 90 | 1–600 |
| `phase_time_penalty_points` | 30 | 0–10,000 |
| `obstacle_points` | 50 | 0–10,000 |
| `intervention_penalty_points` | 5 | 0–1,000 |

Example:

```bash
curl -X PUT http://localhost:8000/api/sdl/settings \
  -H "Content-Type: application/json" \
  -d '{"intervention_penalty_points":10,"obstacle_points":60}'
```

The ten-minute maximum attempt duration is stored as the run setting in the backend model; it is not part of the current settings update request.

### WebSocket

The backend exposes a WebSocket endpoint at:

```text
/ws
```

The frontend derives the WebSocket address from `NEXT_PUBLIC_API_URL`. Clients send the text message `ping` periodically and receive a `pong` response.

SDL broadcasts currently include the following event types:

- `sdl_team_added`
- `sdl_team_renamed`
- `sdl_queue_updated`
- `sdl_run_started`
- `sdl_run_paused`
- `sdl_run_resumed`
- `sdl_run_time_limit`
- `sdl_run_finished`
- `sdl_next_run_ready`
- `sdl_score_updated`
- `sdl_phase_time_penalty`
- `sdl_settings_updated`

The HTTP state endpoint remains the source of truth; clients refresh state periodically to recover from missed WebSocket messages or temporary disconnects.

## Development and testing

### Backend tests

Install the test and lint tools in the backend virtual environment:

```bash
pip install pytest httpx ruff
```

From the repository root:

```bash
ruff check --isolated --select E4,E7,E9,F \
  backend/main.py \
  backend/sdl_models.py \
  backend/routers/sdl.py \
  backend/services/sdl_rules.py \
  backend/tests

python -m compileall -q backend

cd backend
pytest -q
```

The API tests cover queue assignment, single-runner behavior, ordered phase scoring, obstacle and intervention scoring, one-time phase timeout penalties, the ten-minute limit, skipped queue entries, result release and leaderboard ranking.

### Frontend checks

From the frontend directory:

```bash
npm ci
npx tsc --noEmit
npm run build
```

### Continuous integration

GitHub Actions runs on pushes to `master` and pull requests targeting `master`. The workflow has three jobs:

1. **Backend** — Ruff checks, Python compilation and API tests.
2. **Frontend** — TypeScript validation and a production Next.js build.
3. **Docker Compose** — validate the Compose configuration, build both images, start the stack and smoke-test the backend health endpoint and frontend home page.

## Deployment

The repository includes Fly.io configuration for separate frontend and backend apps:

- `fly.backend.toml`
- `fly.frontend.toml`
- `Dockerfile.fly.backend`
- `Dockerfile.fly.frontend`

See **[FLY.md](./FLY.md)** for the deployment steps, app naming, persistent SQLite volume and useful Fly commands.

The current backend uses a local SQLite database and an in-process WebSocket connection manager. Keep it to a single running backend instance unless the persistence and live messaging layers are deliberately changed for a multi-instance deployment.

## Operational and security notes

- The current API does not implement user authentication or role-based access control. Do not expose the operator and jury endpoints to an untrusted public network without adding an appropriate access-control layer.
- Keep the SQLite database volume persistent and back it up before maintenance or resets.
- Use one backend instance for the current SQLite and in-process WebSocket setup.
- Keep the backend URL reachable from every device that uses the frontend, especially when the jury connects from phones over a local network.

## Project structure

```text
SDLcriam/
├── backend/
│   ├── main.py                 # FastAPI application and router registration
│   ├── database.py             # SQLAlchemy engine and schema setup
│   ├── models.py               # Shared and legacy database models
│   ├── sdl_models.py           # SDL queue, run, score and settings models
│   ├── routers/
│   │   └── sdl.py              # SDL HTTP API and competition workflow
│   ├── services/
│   │   ├── sdl_rules.py        # Phase order and scoring helpers
│   │   └── websocket_manager.py
│   └── tests/
│       └── test_sdl_api.py     # SDL API integration tests
├── frontend/
│   ├── app/
│   │   ├── page.tsx            # Control hub
│   │   ├── roulette/           # Queue & Draw
│   │   ├── timer/              # Projector screen
│   │   ├── jury/               # Jury controls
│   │   └── leaderboard/        # Live standings
│   ├── hooks/                  # Shared state, countdown and WebSocket hooks
│   └── lib/
│       └── sdl.ts              # SDL API client and shared types
├── .github/workflows/ci.yml    # Backend, frontend and Docker CI
├── docker-compose.yml
├── FLY.md
└── README.md
```

## License

No `LICENSE` file is currently included in this repository. Add or confirm a license before redistributing this project.
