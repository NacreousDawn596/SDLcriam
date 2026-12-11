from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import engine, Base, apply_schema_updates
import sdl_models  # noqa: F401 — register SDL tables before create_all
from routers import teams, bracket, matches, timer, events, logs, state, sdl
from services.websocket_manager import router as ws_router

Base.metadata.create_all(bind=engine)
apply_schema_updates()

app = FastAPI(title="SDL — Suiveur de Ligne", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(teams.router, prefix="/api/teams", tags=["teams — legacy"])
app.include_router(bracket.router, prefix="/api/bracket", tags=["bracket — legacy"])
app.include_router(matches.router, prefix="/api/matches", tags=["matches — legacy"])
app.include_router(timer.router, prefix="/api/timer", tags=["timer — legacy"])
app.include_router(events.router, prefix="/api/events", tags=["events — legacy"])
app.include_router(logs.router, prefix="/api/logs", tags=["logs — legacy"])
app.include_router(state.router, prefix="/api/state", tags=["state — legacy"])
app.include_router(sdl.router, prefix="/api/sdl", tags=["SDL"])
app.include_router(ws_router)


@app.get("/health")
def health():
    return {"status": "ok", "application": "SDL"}
