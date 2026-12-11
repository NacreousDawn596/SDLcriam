"use client";

import Link from "next/link";
import { useState } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { formatSDLTime, sdlApi } from "@/lib/sdl";
import type { SDLActionType } from "@/lib/sdl";
import { useTimer } from "@/hooks/useTimer";

const PHASES: { key: SDLActionType; label: string }[] = [
  { key: "phase_a", label: "PHASE A" },
  { key: "phase_b", label: "PHASE B" },
  { key: "phase_c", label: "PHASE C" },
  { key: "phase_d", label: "PHASE D" },
  { key: "phase_e", label: "PHASE E" },
];

export default function JuryPage() {
  const { state, error, refresh } = useSDLState();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const run = state?.active_run ?? null;
  const elapsed = useTimer(run?.elapsed_ms ?? 0, run?.status === "running");
  const nextPhase = PHASES.findIndex((phase) => !run?.completed_phases.includes(phase.key));
  const actionEnabled = !!run && run.status === "running" && !busy;

  async function apply(actionType: SDLActionType) {
    if (!run || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await sdlApi.action(run.id, actionType);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not record the jury action.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-3 pb-8 pt-4 sm:px-5">
      <header className="mx-auto flex max-w-xl items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-violet-400/30 bg-violet-500/10 font-display text-xs font-black text-violet-200">SDL</span>
          <span className="font-display text-xs font-bold tracking-[0.17em] text-white">JURY CONTROL</span>
        </Link>
        <Link href="/timer" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] tracking-widest text-zinc-400">PROJECTOR ↗</Link>
      </header>

      <section className="mx-auto mt-5 max-w-xl">
        <div className="panel rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[9px] tracking-[0.22em] text-zinc-500">CURRENT RUNNER</span>
            <span className={`rounded-full border px-2.5 py-1 font-mono text-[9px] tracking-widest ${run?.status === "running" ? "border-violet-400/40 bg-violet-400/10 text-violet-200" : "border-white/10 text-zinc-500"}`}>{run?.status?.toUpperCase() ?? "STANDBY"}</span>
          </div>
          <h1 className="mt-3 break-words font-display text-2xl font-black tracking-wide text-white sm:text-3xl">
            {state?.teams.find((team) => team.id === run?.team_id)?.name ?? "No active runner"}
          </h1>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[9px] tracking-[0.18em] text-zinc-500">CHRONOMETER</p>
              <p className={`mt-1 font-display text-4xl font-black tabular-nums ${run?.status === "running" ? "text-white" : "text-zinc-500"}`}>{formatSDLTime(run ? elapsed : 0)}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[9px] tracking-[0.18em] text-zinc-500">LIVE SCORE</p>
              <p className="mt-1 font-display text-3xl font-black text-violet-200">{run?.score ?? 0}<span className="ml-1 text-xs text-zinc-500">PTS</span></p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between font-mono text-[9px] tracking-widest text-zinc-500">
            <span>MAX 10:00</span><span>{formatSDLTime(run?.remaining_ms ?? 600000)} LEFT (LAST SYNC)</span>
          </div>
        </div>

        {error && <div className="mt-3 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-xs text-rose-200">{error}</div>}
        {notice && <div className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100">{notice}</div>}

        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold tracking-[0.15em] text-white">PHASE VALIDATION</h2>
            <span className="font-mono text-[9px] text-zinc-500">{run?.completed_phases.length ?? 0}/5 DONE</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {PHASES.map((phase, index) => {
              const done = run?.completed_phases.includes(phase.key) ?? false;
              const isNext = index === nextPhase;
              return (
                <button
                  key={phase.key}
                  onClick={() => void apply(phase.key)}
                  disabled={!actionEnabled || done || !isNext}
                  className={`min-h-28 rounded-2xl border p-4 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 ${done ? "border-violet-400/40 bg-violet-500/15" : isNext ? "border-violet-400/50 bg-violet-500/[0.08] hover:bg-violet-500/15" : "border-white/10 bg-white/[0.025]"}`}
                >
                  <span className="font-mono text-[9px] tracking-[0.2em] text-zinc-500">{done ? "VALIDATED" : isNext ? "NEXT ACTION" : "LOCKED"}</span>
                  <span className="mt-3 block font-display text-xl font-black text-white">{phase.label}</span>
                  <span className="mt-1 block font-mono text-xs text-violet-200">+{state?.settings.phase_points ?? 100} PTS</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={() => void apply("obstacle")}
            disabled={!actionEnabled || !!run?.obstacle_done}
            className="min-h-24 rounded-2xl border border-violet-400/40 bg-violet-500/15 p-4 text-left transition active:scale-[0.98] disabled:opacity-35"
          >
            <span className="font-mono text-[9px] tracking-[0.2em] text-violet-200">{run?.obstacle_done ? "RECORDED" : "REWARD"}</span>
            <span className="mt-2 block font-display text-lg font-black text-white">OBSTACLE</span>
            <span className="mt-1 block font-mono text-xs text-violet-200">{run?.obstacle_done ? "✓ DONE" : `+${state?.settings.obstacle_points ?? 50} PTS`}</span>
          </button>
          <button
            onClick={() => void apply("intervention")}
            disabled={!actionEnabled}
            className="min-h-24 rounded-2xl border border-rose-400/30 bg-rose-400/[0.08] p-4 text-left transition active:scale-[0.98] disabled:opacity-35"
          >
            <span className="font-mono text-[9px] tracking-[0.2em] text-rose-200">PENALTY · TAP EACH TIME</span>
            <span className="mt-2 block font-display text-lg font-black text-white">INTERVENTION</span>
            <span className="mt-1 block font-mono text-xs text-rose-200">−{state?.settings.intervention_penalty_points ?? 5} PTS</span>
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[9px] tracking-[0.18em] text-zinc-500">SCORING REMINDER</span>
            <span className="font-mono text-[9px] text-zinc-500">PHASE TARGET {state?.settings.phase_time_limit_seconds ?? 90}S</span>
          </div>
          <p className="mt-2 text-xs leading-5 text-zinc-400">
            A phase gives +{state?.settings.phase_points ?? 100} points. If that phase takes longer than {state?.settings.phase_time_limit_seconds ?? 90} seconds, the system automatically applies −{state?.settings.phase_time_penalty_points ?? 30} points. The obstacle gives +{state?.settings.obstacle_points ?? 50}; each intervention subtracts {state?.settings.intervention_penalty_points ?? 5}.
          </p>
        </div>

        {run?.events?.length ? (
          <div className="mt-5">
            <h2 className="mb-3 font-display text-xs font-bold tracking-[0.15em] text-white">RECENT ACTIONS</h2>
            <div className="space-y-2">
              {[...run.events].reverse().slice(0, 6).map((event) => (
                <div key={event.id} className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                  <span className="text-xs text-zinc-300">{event.label}</span>
                  <b className={`font-mono text-xs ${event.points_delta >= 0 ? "text-violet-200" : "text-rose-200"}`}>{event.points_delta > 0 ? "+" : ""}{event.points_delta}</b>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {!run && (
          <div className="mt-5 rounded-2xl border border-dashed border-white/15 p-6 text-center">
            <p className="text-sm text-zinc-300">No runner is active.</p>
            <p className="mt-1 text-xs text-zinc-500">Ask the operator to start the next team from the projector screen.</p>
            <Link href="/timer" className="mt-4 inline-block rounded-xl bg-violet-500 px-4 py-3 font-mono text-[10px] tracking-widest text-white">OPEN CONTROL ROOM</Link>
          </div>
        )}

        <p className="mt-6 text-center font-mono text-[9px] tracking-[0.16em] text-zinc-700">
          SDL JURY PANEL · ACTIONS ARE SAVED IN REAL TIME
        </p>
      </section>
    </main>
  );
}
