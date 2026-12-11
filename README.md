# SDL — Suiveur de Ligne

Real-time control system for a line-following robot competition. The former tournament-bracket interface has been replaced by a **single-runner queue**: one robot runs at a time, the draw wheel establishes the queue order, and the jury records phase rewards and penalties from phones.

## Competition rules

| Rule | Default |
|---|---:|
| Phase A | +100 pts |
| Phase B | +100 pts |
| Phase C | +100 pts |
| Phase D | +100 pts |
| Phase E | +100 pts |
| Obstacle reward | +50 pts |
| Intervention | −5 pts (configurable) |
| Phase time target | 90 seconds |
| Penalty when a phase exceeds its target | −30 pts |
| Maximum attempt duration | 10 minutes |

The spreadsheet labels the per-phase time row “lw9t” and lists 90 for each phase, alongside a “pénalité temps” of −30 points. This implementation interprets that as a 90-second target for each phase and applies the −30-point deduction when that phase takes longer than 90 seconds. The deduction is recorded as its own score event.

The scoring defaults total **550 points before penalties**: 5 × 100 points for the phases, plus 50 points for the obstacle.

The 10-minute limit is enforced by the backend whenever it processes the active-run state or an action. The projector and jury screens refresh state continuously, so a run is closed at the limit even if the browser timer is not the source of truth.

## Screens

| Route | Purpose | Intended device |
|---|---|---|
| `/` | Navigation hub | Any |
| `/roulette` | Add teams and spin the draw wheel to append queue positions | Operator laptop |
| `/timer` | Large live runner, chronometer, score, queue and event display | Projector |
| `/jury` | Five phase buttons, obstacle reward and intervention penalty | Jury phones |
| `/bracket` | Redirects to the SDL queue screen | Legacy shortcut |

### Queue rules

- Team names remain in the existing `teams` table.
- Add new teams at any time from Queue & Draw.
- Each spin randomly selects one team that has not already been assigned.
- The selected team is appended to the end of the queue; earlier positions never move.
- New teams added after earlier draws remain eligible for later queue positions.
- The next runner is always the first waiting queue entry.

### Jury actions

- Phase buttons are validated in order: A → B → C → D → E.
- A phase can only be validated once per run.
- Each phase grants the configured phase points.
- When a phase takes longer than the 90-second phase target, the backend records a separate time-penalty event.
- The obstacle reward can be recorded once per run.
- Interventions can be recorded repeatedly; the deduction is configurable from Queue & Draw.
- Jury actions are accepted only while the chronometer is running.

## Architecture

- **Frontend:** Next.js 15 App Router, React, TypeScript, Tailwind CSS.
- **Backend:** FastAPI, SQLAlchemy, SQLite.
- **Live updates:** WebSocket broadcasts plus state refresh for recovery.
- **Persistence:** Queue order, active run, timer state, settings and score events are persisted in SQLite.
- **Timer:** Server timestamps and accumulated elapsed time prevent client clock drift. Pausing and resuming retains elapsed time.

The original team records are reused. SDL data is stored in separate `sdl_*` tables, keeping the previous bracket data model isolated from the new single-runner workflow.

## Local development

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: seeds 16 placeholder team records and resets competition data.
python seed.py

uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

API docs: http://localhost:8000/docs

### 2. Frontend

```bash
cd frontend
cp .env.local.example .env.local
npm ci
npm run dev
```

Set `NEXT_PUBLIC_API_URL` in `.env.local` when the backend is not available at `http://localhost:8000`.

Frontend: http://localhost:3000

### 3. Docker

```bash
docker-compose up --build
```

### 4. Fly.io

The two-app Fly.io deployment files remain at the repository root. Follow [FLY.md](./FLY.md) for deployment configuration and persistent SQLite storage.

## API — SDL

Base path: `/api/sdl`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/state` | Teams, queue, active run, recent results and scoring settings |
| POST | `/teams` | Append a team name |
| PATCH | `/teams/{team_id}` | Rename a team |
| POST | `/queue/draw` | Randomly draw and append the next queue entry |
| POST | `/runs/start-next` | Start the first waiting team |
| POST | `/runs/{id}/pause` | Pause the chronometer |
| POST | `/runs/{id}/resume` | Resume the chronometer |
| POST | `/runs/{id}/finish` | Finish the current run |
| POST | `/runs/{id}/actions` | Record a phase, obstacle or intervention |
| PUT | `/settings` | Configure scoring values, including intervention penalty |

The WebSocket endpoint is `/ws`. SDL event types include `sdl_queue_updated`, `sdl_run_started`, `sdl_run_paused`, `sdl_run_resumed`, `sdl_run_time_limit`, `sdl_run_finished` and `sdl_score_updated`.

## CI

GitHub Actions runs on every push to `master` and every pull request targeting `master`.

- Ruff checks the new SDL backend and tests.
- Python compiles all backend modules.
- API integration tests verify queue draw, phase order, one-time obstacle scoring, configurable intervention deductions, phase time penalties and the 10-minute cutoff.
- TypeScript runs with `tsc --noEmit`.
- Next.js builds a production frontend.

## Design

The interface uses a black/charcoal base, grey-white typography and purple as the primary accent. The projector board uses oversized timer and runner typography; the jury page uses large touch targets and a narrow mobile layout.

## License

MIT
