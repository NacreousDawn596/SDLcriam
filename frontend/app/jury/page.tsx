"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { formatSDLTime, sdlApi } from "@/lib/sdl";
import type { SDLActionType } from "@/lib/sdl";
import { useTimer } from "@/hooks/useTimer";
import { usePhaseCountdown } from "@/hooks/usePhaseCountdown";

const PHASES: { key: SDLActionType; label: string }[] = [
  { key: "phase_a", label: "A" },
  { key: "phase_b", label: "B" },
  { key: "phase_c", label: "C" },
  { key: "phase_d", label: "D" },
  { key: "phase_e", label: "E" },
];

export default function JuryPage() {
  const { state, error, refresh } = useSDLState();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const run = state?.active_run ?? null;
  const elapsed = useTimer(run?.elapsed_ms ?? 0, run?.status === "running");
  const waiting = state?.queue.filter((entry) => entry.status === "waiting") ?? [];
  const nextPhase = PHASES.findIndex((phase) => !run?.completed_phases.includes(phase.key));
  const actionEnabled = !!run && run.status === "running" && !busy;
  const currentTeam = state?.teams.find((team) => team.id === run?.team_id);
  const phaseLimitMs = (state?.settings.phase_time_limit_seconds ?? 90) * 1000;
  const phaseRemaining = usePhaseCountdown(
    run?.id ?? null,
    run?.active_phase ?? null,
    run?.phase_penalties ?? 0,
    run?.status ?? "idle",
    run?.phase_remaining_ms ?? phaseLimitMs,
    phaseLimitMs,
  );
  const activePhaseLabel = run?.active_phase ? run.active_phase.replace("phase_", "PHASE ").toUpperCase() : "ALL PHASES DONE";
  const finished = run?.status === "completed" || run?.status === "time_limit";

  async function perform(action: "start" | "pause" | "resume" | "finish" | "next") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (action === "start") await sdlApi.startNext();
      else if (action === "next") await sdlApi.nextRun();
      else if (run && action === "pause") await sdlApi.pause(run.id);
      else if (run && action === "resume") await sdlApi.resume(run.id);
      else if (run && action === "finish") await sdlApi.finish(run.id);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Action failed.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function apply(actionType: SDLActionType) {
    if (!run || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await sdlApi.action(run.id, actionType);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not record this action.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function skip(entryId: number) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await sdlApi.skipQueue(entryId);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not skip this team.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="jury-screen min-h-screen px-3 py-3 sm:px-5">
      <header className="mx-auto flex max-w-5xl items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/sdl-mock-logo.jpg" alt="SDL" width={48} height={48} className="h-10 w-10 rounded-xl object-cover ring-1 ring-violet-300/30" priority />
          <span className="font-display text-sm font-bold tracking-[0.16em] text-white">JURY CONTROL</span>
        </Link>
        <nav className="flex gap-2">
          <Link href="/leaderboard" className="rounded-lg border border-sky-300/25 bg-sky-300/[0.06] px-3 py-2 font-mono text-[9px] tracking-widest text-sky-100">LEADERBOARD ↗</Link>
          <Link href="/timer" className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[9px] tracking-widest text-violet-200">PROJECTOR ↗</Link>
        </nav>
      </header>

      <section className="jury-content mx-auto mt-4 max-w-5xl">
        <section className="jury-run-card panel rounded-3xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-zinc-500">CURRENT TEAM</span>
            <span className={"rounded-full border px-3 py-1 font-mono text-[9px] font-bold tracking-widest " + (run?.status === "running" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : run?.status === "paused" ? "border-amber-300/30 bg-amber-300/10 text-amber-100" : finished ? "border-violet-400/30 bg-violet-400/10 text-violet-200" : "border-white/10 text-zinc-500")}>{run?.status?.replace("_", " ").toUpperCase() ?? "STANDBY"}</span>
          </div>
          <h1 className="mt-2 break-words font-display text-2xl font-black tracking-tight text-white sm:text-4xl">{currentTeam?.name ?? "Ready for next team"}</h1>
          <div className="jury-run-stats mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3 sm:p-4">
              <p className="font-mono text-[8px] font-bold tracking-[0.18em] text-zinc-500">TIME</p>
              <p className="mt-1 font-display text-3xl font-black tabular-nums text-white sm:text-4xl">{formatSDLTime(run ? elapsed : 0)}</p>
            </div>
            <div className="rounded-2xl border border-violet-300/25 bg-violet-500/[0.09] p-3 text-right sm:p-4">
              <p className="font-mono text-[8px] font-bold tracking-[0.18em] text-violet-200/70">TEAM SCORE</p>
              <p className="mt-1 font-display text-4xl font-black leading-none tabular-nums text-violet-100 sm:text-5xl">{run?.score ?? 0}<span className="ml-1 text-xs font-bold text-violet-200/70">PTS</span></p>
            </div>
          </div>
          {run?.active_phase && (
            <div className="jury-phase-clock mt-3 flex items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-violet-500/[0.08] px-4 py-3">
              <div>
                <p className="font-mono text-[8px] font-bold tracking-[0.18em] text-violet-200/70">{activePhaseLabel}</p>
                <p className="mt-1 text-[10px] text-zinc-400">{run.phase_penalties ? "−" + (state?.settings.phase_time_penalty_points ?? 30) + " PTS TIME PENALTY" : "90 SECOND PHASE LIMIT"}</p>
              </div>
              <p className={"font-display text-3xl font-black tabular-nums " + (phaseRemaining <= 10000 ? "text-rose-300" : "text-violet-100")}>{formatSDLTime(phaseRemaining)}</p>
            </div>
          )}
          <div className="jury-run-controls mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {run?.status === "running" && (
              <>
                <button onClick={() => void perform("pause")} disabled={busy} className="jury-control-button border border-amber-300/30 bg-amber-300/10 text-amber-100 hover:bg-amber-300/15">Ⅱ PAUSE</button>
                <button onClick={() => void perform("finish")} disabled={busy} className="jury-control-button border border-rose-400/30 bg-rose-400/10 text-rose-100 hover:bg-rose-400/15">■ FINISH RUN</button>
              </>
            )}
            {run?.status === "paused" && (
              <>
                <button onClick={() => void perform("resume")} disabled={busy} className="jury-control-button border border-emerald-400/30 bg-emerald-400/10 text-emerald-100 hover:bg-emerald-400/15">▶ RESUME</button>
                <button onClick={() => void perform("finish")} disabled={busy} className="jury-control-button border border-rose-400/30 bg-rose-400/10 text-rose-100 hover:bg-rose-400/15">■ FINISH RUN</button>
              </>
            )}
            {finished && <button onClick={() => void perform("next")} disabled={busy} className="jury-control-button col-span-2 border border-violet-300/40 bg-violet-500 text-white shadow-[0_10px_34px_rgba(139,92,246,.25)] hover:bg-violet-400 sm:min-w-52">NEXT RUN →</button>}
            {!run && <button onClick={() => void perform("start")} disabled={busy || waiting.length === 0} className="jury-control-button col-span-2 border border-violet-300/40 bg-violet-500 text-white shadow-[0_10px_34px_rgba(139,92,246,.25)] hover:bg-violet-400 disabled:opacity-35 sm:min-w-52">▶ START NEXT TEAM</button>}
          </div>
        </section>

        {error && <div className="mt-3 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-xs text-rose-200">{error}</div>}
        {notice && <div role="status" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100">{notice}</div>}

        <section className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-xs font-bold tracking-[0.16em] text-white">PHASES</h2>
            <span className="font-mono text-[9px] text-zinc-500">{run?.completed_phases.length ?? 0}/5</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {PHASES.map((phase, index) => {
              const done = run?.completed_phases.includes(phase.key) ?? false;
              const isNext = index === nextPhase;
              return (
                <button key={phase.key} onClick={() => void apply(phase.key)} disabled={!actionEnabled || done || !isNext}
                  className={"jury-phase-card rounded-2xl border p-3 text-center transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 " + (done ? "border-violet-300/40 bg-violet-500/20" : isNext ? "border-violet-300/50 bg-violet-500/[0.09] hover:bg-violet-500/15" : "border-white/10 bg-white/[0.025]")}>
                  <span className="font-mono text-[8px] text-zinc-500">{done ? "DONE" : isNext ? "NEXT" : "—"}</span>
                  <span className="mt-1 block font-display text-2xl font-black text-white sm:text-3xl">{phase.label}</span>
                  <span className="mt-1 block font-mono text-[9px] text-violet-200">+{state?.settings.phase_points ?? 100}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => void apply("obstacle")} disabled={!actionEnabled || !!run?.obstacle_done} className="jury-action-card rounded-2xl border border-violet-300/35 bg-violet-500/[0.12] p-4 text-left transition hover:bg-violet-500/20 disabled:opacity-35">
            <span className="font-mono text-[8px] tracking-widest text-violet-200">{run?.obstacle_done ? "RECORDED" : "BONUS"}</span>
            <span className="mt-1 block font-display text-base font-black text-white sm:text-lg">OBSTACLE</span>
            <span className="mt-1 block font-mono text-xs text-violet-200">{run?.obstacle_done ? "✓ DONE" : "+" + (state?.settings.obstacle_points ?? 50) + " PTS"}</span>
          </button>
          <button onClick={() => void apply("intervention")} disabled={!actionEnabled} className="jury-action-card rounded-2xl border border-rose-400/30 bg-rose-400/[0.08] p-4 text-left transition hover:bg-rose-400/15 disabled:opacity-35">
            <span className="font-mono text-[8px] tracking-widest text-rose-200">PENALTY</span>
            <span className="mt-1 block font-display text-base font-black text-white sm:text-lg">INTERVENTION</span>
            <span className="mt-1 block font-mono text-xs text-rose-200">−{state?.settings.intervention_penalty_points ?? 5} PTS</span>
          </button>
        </div>

        <section className="mt-4 panel rounded-2xl p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xs font-bold tracking-[0.16em] text-white">UP NEXT</h2>
            <span className="font-mono text-[9px] text-zinc-500">{waiting.length} WAITING</span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {waiting.slice(0, 8).map((entry) => (
              <div key={entry.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2">
                <span className="font-mono text-[9px] text-violet-200">{String(entry.position).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{entry.team_name}</span>
                <button onClick={() => void skip(entry.id)} disabled={busy} className="rounded-md border border-white/10 px-2 py-1 font-mono text-[8px] text-zinc-400 hover:border-rose-300/30 hover:text-rose-200 disabled:opacity-30">SKIP</button>
              </div>
            ))}
            {waiting.length === 0 && <p className="py-3 text-center text-xs text-zinc-500 sm:col-span-2">No teams waiting.</p>}
          </div>
          <Link href="/roulette" className="mt-3 block text-center font-mono text-[9px] tracking-widest text-violet-200 hover:text-white">MANAGE WHEEL ↗</Link>
        </section>

        {run?.events?.length ? (
          <section className="mt-4 panel rounded-2xl p-3">
            <h2 className="font-display text-[10px] font-bold tracking-[0.14em] text-zinc-400">RECENT ACTIONS</h2>
            <div className="mt-2 space-y-1.5">
              {[...run.events].reverse().slice(0, 4).map((event) => (
                <div key={event.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.025] px-3 py-2">
                  <span className="truncate text-xs text-zinc-300">{event.label}</span>
                  <b className={"font-mono text-xs " + (event.points_delta >= 0 ? "text-violet-200" : "text-rose-200")}>{event.points_delta > 0 ? "+" : ""}{event.points_delta}</b>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}
