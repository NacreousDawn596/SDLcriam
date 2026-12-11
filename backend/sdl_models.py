from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, BigInteger, String, Text

from database import Base


class SDLQueueEntry(Base):
    __tablename__ = "sdl_queue_entries"

    id = Column(Integer, primary_key=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False, unique=True, index=True)
    position = Column(Integer, nullable=False, unique=True, index=True)
    status = Column(String(20), nullable=False, default="waiting")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class SDLRun(Base):
    __tablename__ = "sdl_runs"

    id = Column(Integer, primary_key=True)
    queue_entry_id = Column(Integer, ForeignKey("sdl_queue_entries.id"), nullable=False, unique=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="running")
    started_at = Column(DateTime, nullable=True)
    stopped_at = Column(DateTime, nullable=True)
    elapsed_ms = Column(BigInteger, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class SDLScoreEvent(Base):
    __tablename__ = "sdl_score_events"

    id = Column(Integer, primary_key=True)
    run_id = Column(Integer, ForeignKey("sdl_runs.id"), nullable=False, index=True)
    action_type = Column(String(40), nullable=False)
    label = Column(String(120), nullable=False)
    points_delta = Column(Integer, nullable=False)
    metadata_json = Column(Text, nullable=False, default="{}")
    source = Column(String(40), nullable=False, default="jury")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class SDLSettings(Base):
    __tablename__ = "sdl_settings"

    id = Column(Integer, primary_key=True, default=1)
    max_time_ms = Column(Integer, nullable=False, default=600000)
    phase_points = Column(Integer, nullable=False, default=100)
    phase_time_limit_seconds = Column(Integer, nullable=False, default=90)
    phase_time_penalty_points = Column(Integer, nullable=False, default=30)
    obstacle_points = Column(Integer, nullable=False, default=50)
    intervention_penalty_points = Column(Integer, nullable=False, default=5)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class SDLState(Base):
    __tablename__ = "sdl_state"

    id = Column(Integer, primary_key=True, default=1)
    active_run_id = Column(Integer, ForeignKey("sdl_runs.id"), nullable=True)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class SDLPhasePenaltyMarker(Base):
    __tablename__ = "sdl_phase_penalty_markers"

    run_id = Column(Integer, ForeignKey("sdl_runs.id"), primary_key=True)
    phase_key = Column(String(20), primary_key=True)
    interval_index = Column(Integer, primary_key=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
