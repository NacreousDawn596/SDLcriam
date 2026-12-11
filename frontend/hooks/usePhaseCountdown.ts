"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts down from the server's current phase remaining time.
 *
 * The API refreshes every second, but this hook deliberately does NOT restart
 * on every refresh. It re-syncs only when the run, phase, or running/paused
 * status changes. Once the countdown reaches zero, it remains there until the
 * jury validates the phase and the next phase starts with a fresh countdown.
 */
export function usePhaseCountdown(
  runId: number | null,
  activePhase: string | null,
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
  }, [runId, activePhase, status, limitMs]);

  return remainingMs;
}
