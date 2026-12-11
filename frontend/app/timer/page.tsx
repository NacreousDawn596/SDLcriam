"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { formatSDLTime, sdlApi } from "@/lib/sdl";
import { useTimer } from "@/hooks/useTimer";
import { usePhaseCountdown } from "@/hooks/usePhaseCountdown";

export default function ProjectorPage() {
  const { state, error, loading, refresh } = useSDLState();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const run = state?.active_run ?? null;
  const elapsed = useTimer(run?.elapsed_ms ?? 0, run?.status === "running");
  const remaining = Math.max(0, (state?.settings.max_time_ms ?? 600000) - elapsed);
  const currentTeam = run ? state?.teams.find((team) => team.id === run.team_id) : null;
  const waiting = useMemo(() => state?.queue.filter((entry) => entry.status === "waiting") ?? [], [state?.queue]);
  const latest = state?.recent_runs.find((entry) => entry.id !== run?.id) ?? (!run ? state?.recent_runs[0] : null);
  const progress = run ? Math.min(100, (elapsed / run.max_time_ms) * 100) : 0;
  const phaseLimitMs = (state?.settings.phase_time_limit_seconds ?? 90) * 1000;
  const phaseRemaining = usePhaseCountdown(
    run?.id ?? null,
    run?.active_phase ?? null,
    run?.phase_penalties ?? 0,
    run?.status ?? "idle",
    run?.phase_remaining_ms ?? phaseLimitMs,
    phaseLimitMs,
  );
  const activePhaseLabel = run?.active_phase ? run.active_phase.replace("phase_", "PHASE ").toUpperCase() : "PHASES COMPLETE";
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

  async function skip(entryId: number) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await sdlApi.skipQueue(entryId);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not skip the team.");
    } finally {
      setBusy(false);
    }
  }

  const phaseLabels = ["A", "B", "C", "D", "E"];

  return (
    <main className="projector-screen flex flex-col gap-3 px-3 py-3 sm:px-4 lg:px-5">
      <header className="projector-header mx-auto flex w-full max-w-[1900px] shrink-0 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/sdl-mock-logo.jpg" alt="SDL" width={52} height={52} className="h-11 w-11 rounded-xl object-cover ring-1 ring-violet-300/30" priority />
          <span className="font-display text-sm font-bold tracking-[0.16em] text-white">LIVE CONTROL</span>
        </Link>
        <nav className="flex gap-2">
          <Link href="/roulette" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] tracking-widest text-zinc-300 hover:border-violet-400/40">QUEUE</Link>
          <Link href="/jury" className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[9px] tracking-widest text-violet-200">JURY ↗</Link>
          <Link href="/leaderboard" className="rounded-lg border border-sky-300/25 bg-sky-300/[0.06] px-3 py-2 font-mono text-[9px] tracking-widest text-sky-100">RANKING ↗</Link>
        </nav>
      </header>

      {(error || notice) && <div role="status" className="mx-auto w-full max-w-[1900px] shrink-0 rounded-xl border border-rose-400/25 bg-rose-400/[0.08] px-4 py-2 text-xs text-rose-100">{notice || error}</div>}

      <section className="projector-layout mx-auto grid w-full max-w-[1900px]">
        <section className="projector-main panel rounded-3xl p-4 sm:p-6 lg:p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-zinc-500">{run ? "RUN #" + String(run.id).padStart(3, "0") : "SDL COMPETITION"}</span>
            <span className={"rounded-full border px-3 py-1 font-mono text-[9px] font-bold tracking-widest " + (run?.status === "running" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : run?.status === "paused" ? "border-amber-300/30 bg-amber-300/10 text-amber-100" : finished ? "border-violet-400/30 bg-violet-400/10 text-violet-200" : "border-white/10 text-zinc-500")}>{run?.status?.replace("_", " ").toUpperCase() ?? (loading ? "CONNECTING" : "STANDBY")}</span>
          </div>

          <div className="projector-center">
            <h1 className="projector-team-name">{currentTeam?.name ?? "READY"}</h1>
            <div className="projector-score-clock">
              <div className="projector-clock">
                <p className="projector-eyebrow">TIME</p>
                <p className={"projector-time " + (run?.status === "running" ? "text-white" : "text-zinc-400")}>{formatSDLTime(run ? elapsed : 0)}</p>
                <p className="projector-remaining">{formatSDLTime(run ? remaining : state?.settings.max_time_ms ?? 600000)} LEFT</p>
                {run?.active_phase && (
                  <div className="projector-phase-clock mt-3 rounded-xl border border-violet-300/25 bg-violet-500/[0.09] px-4 py-2.5">
                    <p className="font-mono text-[8px] font-bold tracking-[0.18em] text-violet-200/75">{activePhaseLabel}</p>
                    <p className={"mt-0.5 font-display text-2xl font-black tabular-nums " + (phaseRemaining <= 10000 ? "text-rose-300" : "text-violet-100")}>{formatSDLTime(phaseRemaining)}</p>
                  </div>
                )}
              </div>
              <div className="projector-score">
                <p className="projector-eyebrow">TEAM SCORE</p>
                <p className="projector-score-value">{run?.score ?? 0}</p>
                <p className="projector-score-unit">POINTS</p>
              </div>
            </div>
          </div>

          <div className="projector-progress"><div style={{ width: progress + "%" }} /></div>

          <div className="projector-phases">
            {phaseLabels.map((phase) => {
              const done = run?.completed_phases.includes("phase_" + phase.toLowerCase()) ?? false;
              return (
                <div key={phase} className={"projector-phase " + (done ? "is-done" : "")}>
                  <span>PHASE</span>
                  <b>{phase}</b>
                  <small>{done ? "✓" : "+" + (state?.settings.phase_points ?? 100)}</small>
                </div>
              );
            })}
          </div>

          <div className="projector-bonuses">
            <span className={run?.obstacle_done ? "bonus-active" : ""}>OBSTACLE {run?.obstacle_done ? "✓" : "+" + (state?.settings.obstacle_points ?? 50)}</span>
            <span>INTERVENTION −{state?.settings.intervention_penalty_points ?? 5}</span>
          </div>

          <div className="projector-controls">
            {run?.status === "running" && (
              <>
                <button onClick={() => void perform("pause")} disabled={busy} className="projector-button button-pause">Ⅱ PAUSE</button>
                <button onClick={() => void perform("finish")} disabled={busy} className="projector-button button-finish">■ FINISH</button>
              </>
            )}
            {run?.status === "paused" && (
              <>
                <button onClick={() => void perform("resume")} disabled={busy} className="projector-button button-start">▶ RESUME</button>
                <button onClick={() => void perform("finish")} disabled={busy} className="projector-button button-finish">■ FINISH</button>
              </>
            )}
            {finished && <button onClick={() => void perform("next")} disabled={busy} className="projector-button button-start">NEXT RUN →</button>}
            {!run && <button onClick={() => void perform("start")} disabled={busy || waiting.length === 0} className="projector-button button-start">▶ START NEXT RUN</button>}
          </div>
        </section>

        <aside className="projector-sidebar">
          <section className="projector-queue panel rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold tracking-[0.12em] text-white">UP NEXT</h2>
              <span className="font-mono text-[9px] text-zinc-500">{waiting.length}</span>
            </div>
            <div className="projector-queue-list mt-3">
              {waiting.map((entry) => (
                <div key={entry.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2">
                  <span className="font-mono text-[9px] text-violet-200">{String(entry.position).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{entry.team_name}</span>
                  <button onClick={() => void skip(entry.id)} disabled={busy} className="rounded-md border border-white/10 px-2 py-1 font-mono text-[8px] text-zinc-500 transition hover:border-rose-300/30 hover:text-rose-200 disabled:opacity-30">SKIP</button>
                </div>
              ))}
              {waiting.length === 0 && <p className="py-6 text-center text-xs text-zinc-500">Queue empty</p>}
            </div>
            <Link href="/roulette" className="mt-3 block rounded-xl border border-white/10 py-2.5 text-center font-mono text-[9px] tracking-widest text-violet-200 hover:bg-white/[0.04]">MANAGE DRAW ↗</Link>
          </section>

          {latest && (
            <section className="projector-latest panel rounded-2xl p-4">
              <p className="font-mono text-[8px] font-bold tracking-[0.18em] text-zinc-500">LAST RESULT</p>
              <p className="mt-2 truncate font-display text-lg font-bold text-white">{state?.teams.find((team) => team.id === latest.team_id)?.name ?? "Team #" + latest.team_id}</p>
              <div className="mt-1 flex items-end justify-between gap-2">
                <span className="font-mono text-[8px] text-zinc-500">{latest.status.replace("_", " ").toUpperCase()} · {formatSDLTime(latest.elapsed_ms)}</span>
                <b className="font-display text-3xl font-black tabular-nums text-violet-200">{latest.score}<small className="ml-1 text-[9px]">PTS</small></b>
              </div>
            </section>
          )}
        </aside>
      </section>
    </main>
  );
}
