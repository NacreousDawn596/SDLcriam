from __future__ import annotations

from collections.abc import Iterable
from typing import Any

PHASES = ("phase_a", "phase_b", "phase_c", "phase_d", "phase_e")
PHASE_LABELS = {
    "phase_a": "Phase A",
    "phase_b": "Phase B",
    "phase_c": "Phase C",
    "phase_d": "Phase D",
    "phase_e": "Phase E",
}


def phase_time_penalty(
    duration_ms: int,
    phase_limit_seconds: int,
    penalty_points: int,
) -> int:
    """Return the signed score delta for a phase that exceeds its 90s-style target."""
    if duration_ms > phase_limit_seconds * 1000:
        return -abs(penalty_points)
    return 0


def score_total(events: Iterable[Any]) -> int:
    return sum(int(event.points_delta) for event in events)


def completed_phases(events: Iterable[Any]) -> list[str]:
    completed = {
        str(event.action_type)
        for event in events
        if str(event.action_type) in PHASES
    }
    return [phase for phase in PHASES if phase in completed]
