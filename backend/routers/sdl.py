import json
import random
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from models import Team
from sdl_models import SDLPhasePenaltyMarker, SDLQueueEntry, SDLRun, SDLScoreEvent, SDLSettings, SDLState
from services.sdl_rules import PHASES, PHASE_LABELS, completed_phases, score_total
from services.websocket_manager import manager

router = APIRouter()


class TeamCreateBody(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class TeamRenameBody(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class ScoreActionBody(BaseModel):
    action_type: Literal["phase_a", "phase_b", "phase_c", "phase_d", "phase_e", "obstacle", "intervention"]
    source: str = Field(default="jury", max_length=40)


class SettingsUpdateBody(BaseModel):
    intervention_penalty_points: int | None = Field(default=None, ge=0, le=1000)
    phase_points: int | None = Field(default=None, ge=0, le=10000)
    phase_time_limit_seconds: int | None = Field(default=None, ge=1, le=600)
    phase_time_penalty_points: int | None = Field(default=None, ge=0, le=10000)
    obstacle_points: int | None = Field(default=None, ge=0, le=10000)


def _settings(db: Session) -> SDLSettings:
    settings = db.query(SDLSettings).filter(SDLSettings.id == 1).first()
    if settings is None:
        settings = SDLSettings(id=1)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


def _state(db: Session) -> SDLState:
    state = db.query(SDLState).filter(SDLState.id == 1).first()
    if state is None:
        state = SDLState(id=1)
        db.add(state)
        db.commit()
        db.refresh(state)
    return state


def _elapsed_ms(run: SDLRun) -> int:
    if run.status == "running" and run.started_at:
        delta = datetime.utcnow() - run.started_at
        return max(0, run.elapsed_ms + int(delta.total_seconds() * 1000))
    return max(0, int(run.elapsed_ms or 0))


def _expire_if_needed(db: Session, run: SDLRun | None, settings: SDLSettings) -> bool:
    if run is None or run.status != "running":
        return False
    if _elapsed_ms(run) < settings.max_time_ms:
        return False

    run.elapsed_ms = settings.max_time_ms
    run.started_at = None
    run.stopped_at = datetime.utcnow()
    run.status = "time_limit"
    queue_entry = db.query(SDLQueueEntry).filter(SDLQueueEntry.id == run.queue_entry_id).first()
    if queue_entry:
        queue_entry.status = "finished"
    # Keep the stopped run selected until the operator explicitly advances.
    db.commit()
    return True


def _event_metadata(event: SDLScoreEvent) -> dict:
    try:
        return json.loads(event.metadata_json or "{}")
    except (TypeError, json.JSONDecodeError):
        return {}


def _event_payload(event: SDLScoreEvent) -> dict:
    return {
        "id": event.id,
        "action_type": event.action_type,
        "label": event.label,
        "points_delta": event.points_delta,
        "metadata": _event_metadata(event),
        "source": event.source,
        "created_at": event.created_at.isoformat() if event.created_at else None,
    }


def _active_phase_state(run: SDLRun, events: list[SDLScoreEvent], settings: SDLSettings) -> dict:
    completed = completed_phases(events)
    active_phase = next((phase for phase in PHASES if phase not in completed), None)
    if active_phase is None:
        return {
            "active_phase": None,
            "phase_elapsed_ms": 0,
            "phase_remaining_ms": 0,
            "phase_penalties": 0,
        }

    previous_phase_events = [event for event in events if event.action_type in PHASES]
    phase_started_at_ms = (
        int(_event_metadata(previous_phase_events[-1]).get("elapsed_ms", 0))
        if previous_phase_events
        else 0
    )
    elapsed_ms = max(0, min(_elapsed_ms(run), settings.max_time_ms) - phase_started_at_ms)
    interval_ms = settings.phase_time_limit_seconds * 1000
    phase_elapsed_ms = min(elapsed_ms, interval_ms)
    phase_remaining_ms = max(0, interval_ms - elapsed_ms)
    phase_penalties = int(any(
        event.action_type == "phase_time_penalty"
        and _event_metadata(event).get("phase") == active_phase
        for event in events
    ))
    return {
        "active_phase": active_phase,
        "phase_elapsed_ms": phase_elapsed_ms,
        "phase_remaining_ms": phase_remaining_ms,
        "phase_penalties": phase_penalties,
    }


def _apply_phase_time_penalties(db: Session, run: SDLRun, settings: SDLSettings) -> list[dict]:
    """Persist exactly one penalty when a phase first reaches its time limit.

    The unique marker row makes this idempotent when the jury and projector
    poll /state at nearly the same time. The phase clock remains at zero after
    the penalty until the jury validates the phase.
    """
    if run.status != "running":
        return []

    events = (
        db.query(SDLScoreEvent)
        .filter(SDLScoreEvent.run_id == run.id)
        .order_by(SDLScoreEvent.id.asc())
        .all()
    )
    clock = _active_phase_state(run, events, settings)
    active_phase = clock["active_phase"]
    if active_phase is None:
        return []

    previous_phase_events = [event for event in events if event.action_type in PHASES]
    phase_started_at_ms = (
        int(_event_metadata(previous_phase_events[-1]).get("elapsed_ms", 0))
        if previous_phase_events
        else 0
    )
    elapsed_ms = max(0, min(_elapsed_ms(run), settings.max_time_ms) - phase_started_at_ms)
    interval_ms = settings.phase_time_limit_seconds * 1000
    if elapsed_ms < interval_ms:
        return []

    # Any recorded penalty for this phase means its one-time time penalty is done.
    if any(
        event.action_type == "phase_time_penalty"
        and _event_metadata(event).get("phase") == active_phase
        for event in events
    ):
        return []

    marker = SDLPhasePenaltyMarker(
        run_id=run.id,
        phase_key=active_phase,
        interval_index=1,
    )
    event = SDLScoreEvent(
        run_id=run.id,
        action_type="phase_time_penalty",
        label=f"Time penalty — {PHASE_LABELS[active_phase]}",
        points_delta=-abs(settings.phase_time_penalty_points),
        metadata_json=json.dumps({
            "phase": active_phase,
            "interval_index": 1,
            "elapsed_ms": phase_started_at_ms + interval_ms,
            "limit_ms": interval_ms,
        }),
        source="system",
    )
    db.add(marker)
    db.add(event)
    try:
        db.commit()
        db.refresh(event)
        return [_event_payload(event)]
    except IntegrityError:
        # Another concurrent poll already recorded this phase's one penalty.
        db.rollback()
        return []


def _run_payload(db: Session, run: SDLRun, settings: SDLSettings) -> dict:
    events = (
        db.query(SDLScoreEvent)
        .filter(SDLScoreEvent.run_id == run.id)
        .order_by(SDLScoreEvent.id.asc())
        .all()
    )
    completed = completed_phases(events)
    phase_times = {}
    for event in events:
        if event.action_type in PHASES:
            phase_times[event.action_type] = _event_metadata(event).get("duration_ms", 0)

    elapsed = min(_elapsed_ms(run), settings.max_time_ms)
    phase_clock = _active_phase_state(run, events, settings)
    return {
        "id": run.id,
        "team_id": run.team_id,
        "queue_entry_id": run.queue_entry_id,
        "status": run.status,
        "elapsed_ms": elapsed,
        "remaining_ms": max(0, settings.max_time_ms - elapsed),
        "max_time_ms": settings.max_time_ms,
        "score": score_total(events),
        "completed_phases": completed,
        "phase_times_ms": phase_times,
        **phase_clock,
        "obstacle_done": any(event.action_type == "obstacle" for event in events),
        "events": [_event_payload(event) for event in events],
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "stopped_at": run.stopped_at.isoformat() if run.stopped_at else None,
    }


def _settings_payload(settings: SDLSettings) -> dict:
    return {
        "max_time_ms": settings.max_time_ms,
        "phase_points": settings.phase_points,
        "phase_time_limit_seconds": settings.phase_time_limit_seconds,
        "phase_time_penalty_points": settings.phase_time_penalty_points,
        "obstacle_points": settings.obstacle_points,
        "intervention_penalty_points": settings.intervention_penalty_points,
    }


def _broadcast_state_event(event_type: str, **payload) -> dict:
    return {"type": event_type, **payload}


@router.get("/state")
async def get_state(db: Session = Depends(get_db)):
    settings = _settings(db)
    state = _state(db)
    active_run = db.query(SDLRun).filter(SDLRun.id == state.active_run_id).first() if state.active_run_id else None
    phase_penalties = _apply_phase_time_penalties(db, active_run, settings) if active_run else []
    if phase_penalties and active_run:
        await manager.broadcast(_broadcast_state_event(
            "sdl_phase_time_penalty",
            run_id=active_run.id,
            penalties=phase_penalties,
        ))
    expired = _expire_if_needed(db, active_run, settings)
    if expired:
        await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=active_run.id))

    active_run = db.query(SDLRun).filter(SDLRun.id == state.active_run_id).first() if state.active_run_id else None
    teams = db.query(Team).order_by(Team.id.asc()).all()
    queue_entries = (
        db.query(SDLQueueEntry)
        .order_by(SDLQueueEntry.position.asc())
        .all()
    )
    queue = []
    for entry in queue_entries:
        team = db.query(Team).filter(Team.id == entry.team_id).first()
        queue.append({
            "id": entry.id,
            "team_id": entry.team_id,
            "team_name": team.name if team else f"Team {entry.team_id}",
            "position": entry.position,
            "status": entry.status,
        })

    history_runs = db.query(SDLRun).order_by(SDLRun.id.desc()).limit(8).all()
    return {
        "teams": [{"id": team.id, "name": team.name} for team in teams],
        "queue": queue,
        "active_run": _run_payload(db, active_run, settings) if active_run else None,
        "recent_runs": [_run_payload(db, run, settings) for run in history_runs],
        "settings": _settings_payload(settings),
    }


@router.post("/teams")
async def create_team(body: TeamCreateBody, db: Session = Depends(get_db)):
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Team name cannot be blank")
    existing = db.query(Team).all()
    if any(team.name.casefold() == name.casefold() for team in existing):
        raise HTTPException(409, "A team with this name already exists")
    team = Team(name=name)
    db.add(team)
    db.commit()
    db.refresh(team)
    await manager.broadcast(_broadcast_state_event("sdl_team_added", team_id=team.id, team_name=team.name))
    return {"id": team.id, "name": team.name}


@router.patch("/teams/{team_id}")
async def rename_team(team_id: int, body: TeamRenameBody, db: Session = Depends(get_db)):
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Team name cannot be blank")
    team = db.query(Team).filter(Team.id == team_id).first()
    if team is None:
        raise HTTPException(404, "Team not found")
    duplicate = db.query(Team).filter(Team.id != team_id).all()
    if any(item.name.casefold() == name.casefold() for item in duplicate):
        raise HTTPException(409, "A team with this name already exists")
    team.name = name
    team.updated_at = datetime.utcnow()
    db.commit()
    await manager.broadcast(_broadcast_state_event("sdl_team_renamed", team_id=team.id, team_name=name))
    return {"id": team.id, "name": team.name}


@router.post("/queue/draw")
async def draw_next_team(db: Session = Depends(get_db)):
    assigned_ids = {entry.team_id for entry in db.query(SDLQueueEntry).all()}
    remaining = [team for team in db.query(Team).order_by(Team.id.asc()).all() if team.id not in assigned_ids]
    if not remaining:
        raise HTTPException(409, "No teams are waiting to be drawn. Add another team to extend the queue.")
    selected = random.SystemRandom().choice(remaining)
    last_position = db.query(SDLQueueEntry).order_by(SDLQueueEntry.position.desc()).first()
    position = (last_position.position if last_position else 0) + 1
    entry = SDLQueueEntry(team_id=selected.id, position=position, status="waiting")
    db.add(entry)
    db.commit()
    db.refresh(entry)
    await manager.broadcast(_broadcast_state_event(
        "sdl_queue_updated",
        queue_entry={"id": entry.id, "team_id": selected.id, "team_name": selected.name, "position": position, "status": "waiting"},
    ))
    return {"id": entry.id, "team_id": selected.id, "team_name": selected.name, "position": position, "status": "waiting"}


@router.post("/queue/{entry_id}/skip")
async def skip_queue_entry(entry_id: int, db: Session = Depends(get_db)):
    entry = db.query(SDLQueueEntry).filter(SDLQueueEntry.id == entry_id).first()
    if entry is None:
        raise HTTPException(404, "Queue entry not found")
    if entry.status != "waiting":
        raise HTTPException(409, "Only a waiting team can be skipped.")
    entry.status = "skipped"
    db.commit()
    team = db.query(Team).filter(Team.id == entry.team_id).first()
    payload = {
        "id": entry.id,
        "team_id": entry.team_id,
        "team_name": team.name if team else f"Team {entry.team_id}",
        "position": entry.position,
        "status": entry.status,
    }
    await manager.broadcast(_broadcast_state_event("sdl_queue_updated", queue_entry=payload))
    return payload


@router.post("/runs/next")
async def prepare_next_run(db: Session = Depends(get_db)):
    state = _state(db)
    active = db.query(SDLRun).filter(SDLRun.id == state.active_run_id).first() if state.active_run_id else None
    if active is None:
        return {"ready": True, "released_run_id": None}
    if active.status in {"running", "paused"}:
        raise HTTPException(409, "Finish the current run before moving to the next team.")
    released_run_id = active.id
    state.active_run_id = None
    state.updated_at = datetime.utcnow()
    db.commit()
    await manager.broadcast(_broadcast_state_event("sdl_next_run_ready", previous_run_id=released_run_id))
    return {"ready": True, "released_run_id": released_run_id}


@router.post("/runs/start-next")
async def start_next_run(db: Session = Depends(get_db)):
    settings = _settings(db)
    state = _state(db)
    active = db.query(SDLRun).filter(SDLRun.id == state.active_run_id).first() if state.active_run_id else None
    if active:
        phase_penalties = _apply_phase_time_penalties(db, active, settings)
        if phase_penalties:
            await manager.broadcast(_broadcast_state_event("sdl_phase_time_penalty", run_id=active.id, penalties=phase_penalties))
    if active and _expire_if_needed(db, active, settings):
        await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=active.id))
    if active is not None:
        raise HTTPException(409, "Press NEXT RUN to release the current result before starting another team.")

    entry = (
        db.query(SDLQueueEntry)
        .filter(SDLQueueEntry.status == "waiting")
        .order_by(SDLQueueEntry.position.asc())
        .first()
    )
    if entry is None:
        raise HTTPException(409, "The queue is empty. Draw teams first.")
    run = SDLRun(
        queue_entry_id=entry.id,
        team_id=entry.team_id,
        status="running",
        started_at=datetime.utcnow(),
        elapsed_ms=0,
    )
    entry.status = "running"
    db.add(run)
    db.commit()
    db.refresh(run)
    state.active_run_id = run.id
    state.updated_at = datetime.utcnow()
    db.commit()
    await manager.broadcast(_broadcast_state_event("sdl_run_started", run_id=run.id, team_id=run.team_id))
    return _run_payload(db, run, settings)


@router.post("/runs/{run_id}/pause")
async def pause_run(run_id: int, db: Session = Depends(get_db)):
    settings = _settings(db)
    run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
    if run is None:
        raise HTTPException(404, "Run not found")
    phase_penalties = _apply_phase_time_penalties(db, run, settings)
    if phase_penalties:
        await manager.broadcast(_broadcast_state_event("sdl_phase_time_penalty", run_id=run.id, penalties=phase_penalties))
    if _expire_if_needed(db, run, settings):
        await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=run.id))
        raise HTTPException(409, "The 10-minute maximum has been reached.")
    if run.status != "running":
        raise HTTPException(409, "Only a running attempt can be paused.")
    run.elapsed_ms = min(_elapsed_ms(run), settings.max_time_ms)
    run.started_at = None
    run.stopped_at = datetime.utcnow()
    run.status = "paused"
    db.commit()
    await manager.broadcast(_broadcast_state_event("sdl_run_paused", run_id=run.id))
    return _run_payload(db, run, settings)


@router.post("/runs/{run_id}/resume")
async def resume_run(run_id: int, db: Session = Depends(get_db)):
    settings = _settings(db)
    run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
    if run is None:
        raise HTTPException(404, "Run not found")
    _expire_if_needed(db, run, settings)
    state = _state(db)
    if run.status != "paused" or state.active_run_id != run.id:
        raise HTTPException(409, "Only the current paused runner can be resumed.")
    run.status = "running"
    run.started_at = datetime.utcnow()
    run.stopped_at = None
    db.commit()
    await manager.broadcast(_broadcast_state_event("sdl_run_resumed", run_id=run.id))
    return _run_payload(db, run, settings)


@router.post("/runs/{run_id}/finish")
async def finish_run(run_id: int, db: Session = Depends(get_db)):
    settings = _settings(db)
    run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
    if run is None:
        raise HTTPException(404, "Run not found")
    phase_penalties = _apply_phase_time_penalties(db, run, settings)
    if phase_penalties:
        await manager.broadcast(_broadcast_state_event("sdl_phase_time_penalty", run_id=run.id, penalties=phase_penalties))
    if _expire_if_needed(db, run, settings):
        await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=run.id))
        raise HTTPException(409, "The 10-minute maximum has been reached.")
    if run.status not in {"running", "paused"}:
        raise HTTPException(409, "This run has already ended.")
    run.elapsed_ms = min(_elapsed_ms(run), settings.max_time_ms)
    run.started_at = None
    run.stopped_at = datetime.utcnow()
    run.status = "completed"
    entry = db.query(SDLQueueEntry).filter(SDLQueueEntry.id == run.queue_entry_id).first()
    if entry:
        entry.status = "finished"
    # Preserve the pointer so the final score and events stay on the board.
    # The operator releases this result through POST /runs/next.
    db.commit()
    payload = _run_payload(db, run, settings)
    await manager.broadcast(_broadcast_state_event("sdl_run_finished", run_id=run.id, score=payload["score"]))
    return payload


@router.post("/runs/{run_id}/actions")
async def add_score_action(run_id: int, body: ScoreActionBody, db: Session = Depends(get_db)):
    settings = _settings(db)
    run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
    if run is None:
        raise HTTPException(404, "Run not found")
    phase_penalties = _apply_phase_time_penalties(db, run, settings)
    if phase_penalties:
        await manager.broadcast(_broadcast_state_event("sdl_phase_time_penalty", run_id=run.id, penalties=phase_penalties))
    if _expire_if_needed(db, run, settings):
        await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=run.id))
        raise HTTPException(409, "The 10-minute maximum has been reached.")
    if run.status != "running":
        raise HTTPException(409, "Jury actions are accepted only while the chronometer is running.")

    events = db.query(SDLScoreEvent).filter(SDLScoreEvent.run_id == run.id).order_by(SDLScoreEvent.id.asc()).all()
    existing_types = {event.action_type for event in events}
    now_elapsed = min(_elapsed_ms(run), settings.max_time_ms)
    if body.action_type in PHASES:
        if body.action_type in existing_types:
            raise HTTPException(409, f"{PHASE_LABELS[body.action_type]} has already been validated.")
        next_phase = next((phase for phase in PHASES if phase not in existing_types), None)
        if body.action_type != next_phase:
            raise HTTPException(409, f"Validate phases in order. Next: {PHASE_LABELS[next_phase]}." if next_phase else "All phases are already complete.")
        previous_phase_elapsed = 0
        previous_phases = [event for event in events if event.action_type in PHASES]
        if previous_phases:
            previous_phase_elapsed = int(_event_metadata(previous_phases[-1]).get("elapsed_ms", 0))
        duration_ms = max(0, now_elapsed - previous_phase_elapsed)
        phase_label = PHASE_LABELS[body.action_type]
        db.add(SDLScoreEvent(
            run_id=run.id,
            action_type=body.action_type,
            label=f"{phase_label} validated",
            points_delta=settings.phase_points,
            metadata_json=json.dumps({"elapsed_ms": now_elapsed, "duration_ms": duration_ms}),
            source=body.source,
        ))
    elif body.action_type == "obstacle":
        if "obstacle" in existing_types:
            raise HTTPException(409, "The obstacle reward has already been recorded.")
        db.add(SDLScoreEvent(
            run_id=run.id,
            action_type="obstacle",
            label="Obstacle completed",
            points_delta=settings.obstacle_points,
            metadata_json="{}",
            source=body.source,
        ))
    else:
        db.add(SDLScoreEvent(
            run_id=run.id,
            action_type="intervention",
            label="Jury intervention",
            points_delta=-settings.intervention_penalty_points,
            metadata_json="{}",
            source=body.source,
        ))

    db.commit()
    payload = _run_payload(db, run, settings)
    await manager.broadcast(_broadcast_state_event("sdl_score_updated", run_id=run.id, score=payload["score"]))
    return payload


@router.put("/settings")
async def update_settings(body: SettingsUpdateBody, db: Session = Depends(get_db)):
    settings = _settings(db)
    for field_name in (
        "intervention_penalty_points",
        "phase_points",
        "phase_time_limit_seconds",
        "phase_time_penalty_points",
        "obstacle_points",
    ):
        value = getattr(body, field_name)
        if value is not None:
            setattr(settings, field_name, value)
    settings.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(settings)
    payload = _settings_payload(settings)
    await manager.broadcast(_broadcast_state_event("sdl_settings_updated", settings=payload))
    return payload


@router.get("/leaderboard")
async def get_leaderboard(db: Session = Depends(get_db)):
    """Return all registered teams ordered by their best recorded competition result."""
    settings = _settings(db)
    teams = db.query(Team).order_by(Team.id.asc()).all()
    runs = db.query(SDLRun).order_by(SDLRun.id.desc()).all()
    for active in runs:
        if active.status != "running":
            continue
        penalties = _apply_phase_time_penalties(db, active, settings)
        if penalties:
            await manager.broadcast(_broadcast_state_event(
                "sdl_phase_time_penalty", run_id=active.id, penalties=penalties
            ))
        if _expire_if_needed(db, active, settings):
            await manager.broadcast(_broadcast_state_event("sdl_run_time_limit", run_id=active.id))
    latest_by_team: dict[int, SDLRun] = {}
    for run in runs:
        latest_by_team.setdefault(run.team_id, run)

    rows = []
    for team in teams:
        run = latest_by_team.get(team.id)
        if run is None:
            rows.append({
                "team_id": team.id,
                "team_name": team.name,
                "run_id": None,
                "score": 0,
                "status": "not_started",
                "elapsed_ms": 0,
                "completed_phases": [],
                "obstacle_done": False,
            })
            continue
        payload = _run_payload(db, run, settings)
        rows.append({
            "team_id": team.id,
            "team_name": team.name,
            "run_id": run.id,
            "score": payload["score"],
            "status": run.status,
            "elapsed_ms": payload["elapsed_ms"],
            "completed_phases": payload["completed_phases"],
            "obstacle_done": payload["obstacle_done"],
        })

    rows.sort(key=lambda row: (
        -row["score"],
        -len(row["completed_phases"]),
        row["elapsed_ms"] if row["run_id"] is not None else settings.max_time_ms + 1,
        row["team_name"].casefold(),
    ))
    for rank, row in enumerate(rows, start=1):
        row["rank"] = rank
    return rows
