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
    assert state["active_run"] is None
    assert state["recent_runs"][0]["status"] == "time_limit"
    assert state["recent_runs"][0]["elapsed_ms"] == 1000
