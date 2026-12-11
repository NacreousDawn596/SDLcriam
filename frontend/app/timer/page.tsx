"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { formatSDLTime, sdlApi } from "@/lib/sdl";
import { useTimer } from "@/hooks/useTimer";

function ActionButton({ children, onClick, disabled, secondary = false }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-5 py-3 font-display text-xs font-bold tracking-[0.16em] transition disabled:cursor-not-allowed disabled:opacity-35 ${secondary ? "border border-white/10 bg-white/[0.04] text-zinc-300 hover:border-violet-400/40" : "bg-violet-500 text-white shadow-[0_8px_30px_rgba(139,92,246,0.2)] hover:bg-violet-400"}`}
    >
      {children}
    </button>
  );
}

export default function ProjectorPage() {
  const { state, error, loading, refresh } = useSDLState();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const run = state?.active_run ?? null;
  const elapsed = useTimer(run?.elapsed_ms ?? 0, run?.status === "running");
  const remaining = Math.max(0, (state?.settings.max_time_ms ?? 600000) - elapsed);
  const currentTeam = run ? state?.teams.find((team) => team.id === run.team_id) : null;
  const waiting = useMemo(() => state?.queue.filter((entry) => entry.status === "waiting") ?? [], [state?.queue]);
  const latest = state?.recent_runs[0] ?? null;

  async function perform(action: "start" | "pause" | "resume" | "finish") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (action === "start") await sdlApi.startNext();
      else if (run && action === "pause") await sdlApi.pause(run.id);
      else if (run && action === "resume") await sdlApi.resume(run.id);
      else if (run && action === "finish") await sdlApi.finish(run.id);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  const phaseLabels = ["A", "B", "C", "D", "E"];
  const progress = run ? Math.min(100, (elapsed / run.max_time_ms) * 100) : 0;

  return (
    <main className="min-h-screen px-4 py-5 sm:px-7 lg:px-10">
      <header className="mx-auto flex max-w-[1800px] items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-400/30 bg-violet-500/10 font-display text-sm font-black text-violet-300">SDL</span>
          <span>
            <span className="block font-display text-sm font-bold tracking-[0.18em] text-white">LIVE CONTROL</span>
            <span className="block font-mono text-[9px] tracking-[0.18em] text-zinc-500">PROJECTOR VIEW</span>
          </span>
        </Link>
        <nav className="flex gap-2">
          <Link href="/roulette" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[10px] tracking-widest text-zinc-300 hover:border-violet-400/40">QUEUE</Link>
          <Link href="/jury" className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[10px] tracking-widest text-violet-200">JURY ↗</Link>
        </nav>
      </header>

      <section className="mx-auto mt-8 max-w-[1800px]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] text-violet-300">SUIVEUR DE LIGNE · LIVE RUN</p>
            <h1 className="mt-2 font-display text-3xl font-black tracking-tight text-white sm:text-5xl">COMPETITION BOARD</h1>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-right">
            <div className="font-mono text-[9px] tracking-[0.2em] text-zinc-500">MAXIMUM RUN TIME</div>
            <div className="mt-1 font-display text-xl font-bold text-white">{formatSDLTime(state?.settings.max_time_ms ?? 600000)}</div>
          </div>
        </div>

        {error && <div className="mt-5 rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-200">{error} — check that the backend is online.</div>}
        {notice && <div className="mt-5 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100">{notice}</div>}

        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="panel overflow-hidden rounded-3xl p-5 sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-[0.24em] text-zinc-500">CURRENT RUNNER</span>
              {run ? (
                <span className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-widest ${run.status === "running" ? "border-violet-400/40 bg-violet-400/10 text-violet-200" : "border-amber-300/30 bg-amber-300/10 text-amber-100"}`}>
                  {run.status.toUpperCase()}
                </span>
              ) : <span className="rounded-full border border-white/10 px-3 py-1 font-mono text-[10px] tracking-widest text-zinc-500">STANDBY</span>}
            </div>

            <div className="mt-8 text-center">
              <p className="font-mono text-[10px] tracking-[0.28em] text-zinc-500">{run ? `RUN #${String(run.id).padStart(3, "0")}` : "WAITING FOR NEXT RUN"}</p>
              <h2 className="mt-3 break-words font-display text-3xl font-black tracking-wide text-white sm:text-5xl lg:text-6xl">
                {currentTeam?.name ?? "READY"}
              </h2>
              <div className={`mx-auto mt-8 font-display text-[clamp(4rem,12vw,10rem)] font-black leading-none tabular-nums tracking-tight ${run?.status === "running" ? "text-white" : "text-zinc-500"}`}>
                {formatSDLTime(run ? elapsed : 0)}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-xs tracking-[0.16em]">
                <span className="text-zinc-400">REMAINING <b className="ml-2 text-white">{formatSDLTime(run ? remaining : state?.settings.max_time_ms ?? 600000)}</b></span>
                <span className="text-zinc-400">SCORE <b className="ml-2 text-violet-200">{run?.score ?? 0} PTS</b></span>
              </div>
            </div>

            <div className="mt-9 h-2 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full bg-violet-400 transition-[width] duration-300" style={{ width: `${run ? progress : 0}%` }} />
            </div>
            <div className="mt-2 flex justify-between font-mono text-[9px] tracking-[0.15em] text-zinc-600">
              <span>00:00</span><span>10:00 LIMIT</span>
            </div>

            <div className="mt-8 grid grid-cols-5 gap-2 sm:gap-3">
              {phaseLabels.map((phase) => {
                const done = run?.completed_phases.includes(`phase_${phase.toLowerCase()}`) ?? false;
                return (
                  <div key={phase} className={`rounded-xl border p-3 text-center sm:p-4 ${done ? "border-violet-400/40 bg-violet-500/15" : "border-white/10 bg-white/[0.025]"}`}>
                    <div className="font-mono text-[9px] tracking-widest text-zinc-500">PHASE</div>
                    <div className={`mt-1 font-display text-2xl font-black sm:text-3xl ${done ? "text-violet-200" : "text-zinc-600"}`}>{phase}</div>
                    <div className="mt-1 font-mono text-[9px] text-zinc-500">{done ? "DONE" : `+${state?.settings.phase_points ?? 100}`}</div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <span className={`rounded-lg border px-3 py-2 font-mono text-[10px] tracking-widest ${run?.obstacle_done ? "border-violet-400/40 bg-violet-500/10 text-violet-200" : "border-white/10 text-zinc-500"}`}>
                OBSTACLE {run?.obstacle_done ? "✓ +50 PTS" : `+ ${state?.settings.obstacle_points ?? 50} PTS`}
              </span>
              <span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[10px] tracking-widest text-zinc-500">
                INTERVENTION −{state?.settings.intervention_penalty_points ?? 5} PTS
              </span>
              <span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[10px] tracking-widest text-zinc-500">
                PHASE OVER {state?.settings.phase_time_limit_seconds ?? 90}S: −{state?.settings.phase_time_penalty_points ?? 30} PTS
              </span>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {!run && <ActionButton onClick={() => void perform("start")} disabled={busy || waiting.length === 0}>{busy ? "PLEASE WAIT…" : "▶ START NEXT RUN"}</ActionButton>}
              {run?.status === "running" && <ActionButton onClick={() => void perform("pause")} disabled={busy}>Ⅱ PAUSE</ActionButton>}
              {run?.status === "paused" && <ActionButton onClick={() => void perform("resume")} disabled={busy}>▶ RESUME</ActionButton>}
              {run && <ActionButton secondary onClick={() => void perform("finish")} disabled={busy}>FINISH RUN</ActionButton>}
            </div>
            <p className="mt-4 text-center font-mono text-[9px] tracking-[0.15em] text-zinc-600">
              {loading ? "CONNECTING…" : run ? "JURY ACTIONS SYNC LIVE" : `${waiting.length} RUNNER(S) IN QUEUE`}
            </p>
          </section>

          <aside className="flex flex-col gap-5">
            <section className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold tracking-[0.15em] text-white">UP NEXT</h3>
                <span className="font-mono text-[10px] text-zinc-500">{waiting.length} WAITING</span>
              </div>
              <div className="mt-4 space-y-2">
                {waiting.slice(0, 8).map((entry) => (
                  <div key={entry.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500/10 font-mono text-xs text-violet-200">{String(entry.position).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-200">{entry.team_name}</span>
                    <span className="font-mono text-[9px] text-zinc-600">WAIT</span>
                  </div>
                ))}
                {waiting.length === 0 && <p className="py-8 text-center text-sm text-zinc-500">Queue is empty. Add teams and draw the order.</p>}
              </div>
              <Link href="/roulette" className="mt-4 block rounded-xl border border-white/10 py-3 text-center font-mono text-[10px] tracking-widest text-zinc-300 hover:border-violet-400/40">MANAGE QUEUE →</Link>
            </section>

            <section className="panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold tracking-[0.15em] text-white">LATEST RESULT</h3>
              {latest ? (
                <div className="mt-4">
                  <p className="text-lg font-bold text-zinc-100">{state?.teams.find((team) => team.id === latest.team_id)?.name ?? `Team #${latest.team_id}`}</p>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="font-mono text-xs text-zinc-500">{latest.status.replace("_", " ").toUpperCase()}</span>
                    <span className="font-display text-3xl font-black text-violet-200">{latest.score}<small className="ml-1 text-xs text-zinc-500">PTS</small></span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-zinc-500">{formatSDLTime(latest.elapsed_ms)}</p>
                </div>
              ) : <p className="mt-4 text-sm text-zinc-500">No completed runs yet.</p>}
            </section>

            <section className="rounded-2xl border border-violet-400/20 bg-violet-500/[0.06] p-5">
              <p className="font-mono text-[10px] tracking-[0.2em] text-violet-200">SCORING KEY</p>
              <div className="mt-3 space-y-2 text-xs text-zinc-400">
                <div className="flex justify-between"><span>Each phase</span><b className="text-zinc-100">+{state?.settings.phase_points ?? 100}</b></div>
                <div className="flex justify-between"><span>Obstacle</span><b className="text-zinc-100">+{state?.settings.obstacle_points ?? 50}</b></div>
                <div className="flex justify-between"><span>Intervention</span><b className="text-rose-300">−{state?.settings.intervention_penalty_points ?? 5}</b></div>
                <div className="flex justify-between"><span>Late phase</span><b className="text-rose-300">−{state?.settings.phase_time_penalty_points ?? 30}</b></div>
              </div>
            </section>
          </aside>
        </div>

        {run?.events?.length ? (
          <section className="panel mt-5 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold tracking-[0.15em] text-white">LIVE SCORE EVENTS</h3>
              <span className="font-mono text-[9px] tracking-widest text-zinc-500">LATEST FIRST</span>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...run.events].reverse().slice(0, 9).map((event) => (
                <div key={event.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                  <span className="truncate text-xs text-zinc-300">{event.label}</span>
                  <b className={`whitespace-nowrap font-mono text-xs ${event.points_delta >= 0 ? "text-violet-200" : "text-rose-300"}`}>{event.points_delta > 0 ? "+" : ""}{event.points_delta} pts</b>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}
