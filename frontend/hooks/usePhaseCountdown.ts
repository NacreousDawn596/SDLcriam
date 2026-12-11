"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts down once for each phase.
 *
 * Once the backend reports that the phase's one-time time penalty has been
 * recorded, this phase is permanently locked at zero. The lock survives
 * ordinary state refreshes, pause/resume, and component remounts; it is
 * cleared only when the run or active phase changes.
 */
export function usePhaseCountdown(
  runId: number | null,
  activePhase: string | null,
  phasePenalties: number,
  status: string,
  serverRemainingMs: number,
  limitMs: number,
): number {
  const [remainingMs, setRemainingMs] = useState(serverRemainingMs);
  const serverRemainingRef = useRef(serverRemainingMs);
  const phaseKey = runId !== null && activePhase !== null ? `${runId}:${activePhase}` : null;
  const currentPhaseKeyRef = useRef<string | null>(phaseKey);
  const expiredPhaseKeyRef = useRef<string | null>(null);

  // Capture fresh server values without restarting the interval on each poll.
  serverRemainingRef.current = serverRemainingMs;

  useEffect(() => {
    // A different phase is the only event that clears the expiry lock.
    if (currentPhaseKeyRef.current !== phaseKey) {
      currentPhaseKeyRef.current = phaseKey;
      expiredPhaseKeyRef.current = null;
    }

    if (phaseKey === null) {
      setRemainingMs(0);
      return;
    }

    // The server's recorded penalty is authoritative. Never start this phase
    // again, even if a stale response or a remount reports a positive value.
    if (phasePenalties > 0 || expiredPhaseKeyRef.current === phaseKey) {
      expiredPhaseKeyRef.current = phaseKey;
      setRemainingMs(0);
      return;
    }

    const initialRemaining = Math.max(0, Math.min(limitMs, serverRemainingRef.current));
    if (initialRemaining <= 0) {
      expiredPhaseKeyRef.current = phaseKey;
      setRemainingMs(0);
      return;
    }

    setRemainingMs(initialRemaining);
    if (status !== "running") return;

    const syncStartedAt = Date.now();
    const intervalId = window.setInterval(() => {
      const next = Math.max(0, initialRemaining - (Date.now() - syncStartedAt));
      if (next <= 0) {
        expiredPhaseKeyRef.current = phaseKey;
        setRemainingMs(0);
        window.clearInterval(intervalId);
        return;
      }
      setRemainingMs(next);
    }, 50);

    return () => window.clearInterval(intervalId);
  }, [runId, activePhase, phaseKey, phasePenalties, status, limitMs]);

  return remainingMs;
}
