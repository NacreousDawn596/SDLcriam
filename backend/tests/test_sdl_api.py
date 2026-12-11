import sys
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from database import Base, get_db
from sdl_models import SDLRun, SDLSettings
import main


@pytest.fixture()
def app_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[get_db] = override_get_db
    with TestClient(main.app) as test_client:
        yield test_client, TestingSessionLocal
    main.app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_queue_draw_and_single_runner_scoring(app_client):
    client, _session_factory = app_client
    first = client.post("/api/sdl/teams", json={"name": "LineRiders"}).json()
    second = client.post("/api/sdl/teams", json={"name": "TrackLab"}).json()
    assert first["id"] != second["id"]

    draw_one = client.post("/api/sdl/queue/draw")
    draw_two = client.post("/api/sdl/queue/draw")
    assert draw_one.status_code == 200
    assert draw_two.status_code == 200
    assert draw_one.json()["position"] == 1
    assert draw_two.json()["position"] == 2

    run_response = client.post("/api/sdl/runs/start-next")
    assert run_response.status_code == 200
    run_id = run_response.json()["id"]
    assert run_response.json()["status"] == "running"

    for phase in ("phase_a", "phase_b", "phase_c", "phase_d", "phase_e"):
        response = client.post(
            f"/api/sdl/runs/{run_id}/actions",
            json={"action_type": phase},
        )
        assert response.status_code == 200, response.text

    assert client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "obstacle"},
    ).status_code == 200
    assert client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "intervention"},
    ).status_code == 200

    state = client.get("/api/sdl/state").json()
    assert state["active_run"]["id"] == run_id
    assert state["active_run"]["completed_phases"] == [
        "phase_a", "phase_b", "phase_c", "phase_d", "phase_e"
    ]
    assert state["active_run"]["obstacle_done"] is True
    assert state["active_run"]["score"] == 545

    duplicate_phase = client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "phase_a"},
    )
    assert duplicate_phase.status_code == 409


def test_phase_time_penalty_is_applied_once_for_a_late_phase(app_client):
    client, session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "LateBot"})
    client.post("/api/sdl/queue/draw")
    run_id = client.post("/api/sdl/runs/start-next").json()["id"]

    with session_factory() as db:
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=91)
        db.commit()

    response = client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "phase_a"},
    )
    assert response.status_code == 200
    assert response.json()["score"] == 70
    assert any(event["action_type"] == "phase_time_penalty" for event in response.json()["events"])


def test_intervention_penalty_is_configurable(app_client):
    client, _session_factory = app_client
    settings = client.put(
        "/api/sdl/settings",
        json={"intervention_penalty_points": 12},
    )
    assert settings.status_code == 200
    assert settings.json()["intervention_penalty_points"] == 12

    client.post("/api/sdl/teams", json={"name": "SoloBot"})
    client.post("/api/sdl/queue/draw")
    run_id = client.post("/api/sdl/runs/start-next").json()["id"]
    action = client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "intervention"},
    )
    assert action.status_code == 200
    assert action.json()["score"] == -12


def test_ten_minute_cap_ends_attempt(app_client):
    client, session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "TimerBot"})
    client.post("/api/sdl/queue/draw")
    run_id = client.post("/api/sdl/runs/start-next").json()["id"]

    with session_factory() as db:
        settings = db.query(SDLSettings).filter(SDLSettings.id == 1).first()
        settings.max_time_ms = 1000
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=2)
        db.commit()

    state = client.get("/api/sdl/state").json()
    assert state["active_run"]["id"] == run_id
    assert state["active_run"]["status"] == "time_limit"
    assert state["active_run"]["elapsed_ms"] == 1000

    released = client.post("/api/sdl/runs/next")
    assert released.status_code == 200
    after_next = client.get("/api/sdl/state").json()
    assert after_next["active_run"] is None
    assert after_next["recent_runs"][0]["status"] == "time_limit"
    assert after_next["recent_runs"][0]["elapsed_ms"] == 1000


def test_finish_preserves_final_result_until_next_run_is_pressed(app_client):
    client, _session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "FinishBot"})
    client.post("/api/sdl/teams", json={"name": "NextBot"})
    client.post("/api/sdl/queue/draw")
    client.post("/api/sdl/queue/draw")

    run_id = client.post("/api/sdl/runs/start-next").json()["id"]
    client.post(f"/api/sdl/runs/{run_id}/actions", json={"action_type": "phase_a"})
    finished = client.post(f"/api/sdl/runs/{run_id}/finish")
    assert finished.status_code == 200
    final_score = finished.json()["score"]

    state = client.get("/api/sdl/state").json()
    assert state["active_run"]["id"] == run_id
    assert state["active_run"]["status"] == "completed"
    assert state["active_run"]["score"] == final_score
    assert len(state["active_run"]["events"]) == 1

    blocked = client.post("/api/sdl/runs/start-next")
    assert blocked.status_code == 409
    assert client.post("/api/sdl/runs/next").status_code == 200
    assert client.get("/api/sdl/state").json()["active_run"] is None

    second_run = client.post("/api/sdl/runs/start-next")
    assert second_run.status_code == 200
    assert second_run.json()["id"] != run_id
    old_result = next(item for item in client.get("/api/sdl/state").json()["recent_runs"] if item["id"] == run_id)
    assert old_result["score"] == final_score
    assert len(old_result["events"]) == 1


def test_skip_waiting_team_preserves_queue_entry_and_excludes_it_from_start(app_client):
    client, _session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "SkipBot"})
    client.post("/api/sdl/teams", json={"name": "RunBot"})
    draw_one = client.post("/api/sdl/queue/draw").json()
    draw_two = client.post("/api/sdl/queue/draw").json()

    skipped = client.post(f"/api/sdl/queue/{draw_one['id']}/skip")
    assert skipped.status_code == 200
    assert skipped.json()["status"] == "skipped"

    started = client.post("/api/sdl/runs/start-next")
    assert started.status_code == 200
    assert started.json()["team_id"] == draw_two["team_id"]

    state = client.get("/api/sdl/state").json()
    skipped_entry = next(entry for entry in state["queue"] if entry["id"] == draw_one["id"])
    assert skipped_entry["status"] == "skipped"


def test_phase_timer_penalizes_once_then_stays_at_zero_until_next_phase(app_client):
    client, session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "PhaseClockBot"})
    client.post("/api/sdl/queue/draw")
    run_id = client.post("/api/sdl/runs/start-next").json()["id"]

    # Phase A expires after 90 seconds: one -30 penalty, clock stays at zero.
    with session_factory() as db:
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=95)
        db.commit()

    first_expiry = client.get("/api/sdl/state").json()["active_run"]
    assert first_expiry["active_phase"] == "phase_a"
    assert first_expiry["score"] == -30
    assert first_expiry["phase_penalties"] == 1
    assert first_expiry["phase_elapsed_ms"] == 90_000
    assert first_expiry["phase_remaining_ms"] == 0

    # Much more time passes, but the same phase gets no more penalties or time.
    with session_factory() as db:
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=185)
        db.commit()

    still_expired = client.get("/api/sdl/state").json()["active_run"]
    assert still_expired["active_phase"] == "phase_a"
    assert still_expired["score"] == -30
    assert still_expired["phase_penalties"] == 1
    assert still_expired["phase_elapsed_ms"] == 90_000
    assert still_expired["phase_remaining_ms"] == 0
    phase_a_penalties = [
        event for event in still_expired["events"]
        if event["action_type"] == "phase_time_penalty"
        and event["metadata"].get("phase") == "phase_a"
    ]
    assert len(phase_a_penalties) == 1

    # Validating A starts B with a fresh 90-second countdown.
    validated = client.post(
        f"/api/sdl/runs/{run_id}/actions",
        json={"action_type": "phase_a"},
    )
    assert validated.status_code == 200
    assert validated.json()["active_phase"] == "phase_b"
    assert validated.json()["phase_elapsed_ms"] < 1000
    assert validated.json()["phase_remaining_ms"] > 89_000
    assert validated.json()["score"] == 70

    # B gets its own one-time penalty after its own 90 seconds.
    with session_factory() as db:
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=280)
        db.commit()

    phase_b_expiry = client.get("/api/sdl/state").json()["active_run"]
    assert phase_b_expiry["active_phase"] == "phase_b"
    assert phase_b_expiry["score"] == 40
    assert phase_b_expiry["phase_penalties"] == 1
    assert phase_b_expiry["phase_remaining_ms"] == 0

    # A further interval still does not deduct anything from Phase B.
    with session_factory() as db:
        run = db.query(SDLRun).filter(SDLRun.id == run_id).first()
        run.started_at = datetime.utcnow() - timedelta(seconds=370)
        db.commit()

    phase_b_still_expired = client.get("/api/sdl/state").json()["active_run"]
    assert phase_b_still_expired["score"] == 40
    assert phase_b_still_expired["phase_penalties"] == 1
    assert phase_b_still_expired["phase_remaining_ms"] == 0
    phase_b_penalties = [
        event for event in phase_b_still_expired["events"]
        if event["action_type"] == "phase_time_penalty"
        and event["metadata"].get("phase") == "phase_b"
    ]
    assert len(phase_b_penalties) == 1



def test_leaderboard_ranks_all_registered_teams_and_includes_unstarted(app_client):
    client, _session_factory = app_client
    client.post("/api/sdl/teams", json={"name": "Blue Comets"})
    client.post("/api/sdl/teams", json={"name": "Navy Rockets"})
    client.post("/api/sdl/queue/draw")
    run = client.post("/api/sdl/runs/start-next").json()

    response = client.get("/api/sdl/leaderboard")
    assert response.status_code == 200
    entries = response.json()
    assert len(entries) == 2
    assert entries[0]["rank"] == 1
    assert entries[0]["team_id"] == run["team_id"]
    assert entries[0]["score"] == 0
    assert entries[0]["status"] == "running"
    assert entries[1]["rank"] == 2
    assert entries[1]["status"] == "not_started"
