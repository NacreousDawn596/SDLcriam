"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts down from the server's current phase remaining time.
 *
 * The API refreshes every second, but this hook deliberately does NOT restart
 * on every refresh. It re-syncs only when the run, phase, phase penalty count,
 * or running/paused status changes. When a 90-second interval expires, the
 * backend records the -30 event and increments phasePenalties; that is the
 * signal to start the same phase's next countdown interval.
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

  // Keep the most recent server value available, but don't reset the running
  // countdown from ordinary once-a-second state refreshes.
  serverRemainingRef.current = serverRemainingMs;

  useEffect(() => {
    const initialRemaining = Math.max(0, Math.min(limitMs, serverRemainingRef.current));
    setRemainingMs(initialRemaining);

    if (status !== "running" || runId === null || activePhase === null) {
      return;
    }

    const syncStartedAt = Date.now();
    const intervalId = window.setInterval(() => {
      const next = Math.max(0, initialRemaining - (Date.now() - syncStartedAt));
      setRemainingMs(next);
    }, 50);

    return () => window.clearInterval(intervalId);
  }, [runId, activePhase, phasePenalties, status, limitMs]);

  return remainingMs;
}
