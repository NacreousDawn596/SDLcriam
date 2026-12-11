"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { sdlApi } from "@/lib/sdl";

export default function QueuePage() {
  const { state, error, refresh } = useSDLState();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [notice, setNotice] = useState("");
  const [penaltyValue, setPenaltyValue] = useState("5");
  const queuedIds = useMemo(() => new Set(state?.queue.map((entry) => entry.team_id) ?? []), [state?.queue]);
  const available = state?.teams.filter((team) => !queuedIds.has(team.id)) ?? [];

  useEffect(() => {
    if (state?.settings) setPenaltyValue(String(state.settings.intervention_penalty_points));
  }, [state?.settings.intervention_penalty_points]);

  async function addTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setNotice("");
    try {
      await sdlApi.addTeam(trimmed);
      setName("");
      await refresh();
      setNotice(`${trimmed} added. Draw when ready.`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not add the team.");
    } finally {
      setSaving(false);
    }
  }

  async function spin() {
    if (spinning || available.length === 0) return;
    setSpinning(true);
    setNotice("");
    try {
      const [drawn] = await Promise.all([
        sdlApi.drawNext(),
        new Promise((resolve) => window.setTimeout(resolve, 1100)),
      ]);
      setSelected(drawn.team_name);
      await refresh();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "The wheel could not draw a team.");
    } finally {
      setSpinning(false);
    }
  }

  async function saveInterventionPenalty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(penaltyValue);
    if (!Number.isFinite(value) || value < 0 || value > 1000) {
      setNotice("Enter an intervention penalty between 0 and 1000 points.");
      return;
    }
    setSaving(true);
    try {
      await sdlApi.updateSettings({ intervention_penalty_points: value });
      await refresh();
      setNotice("Intervention penalty updated.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not update settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:px-7 lg:px-10">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-400/30 bg-violet-500/10 font-display text-sm font-black text-violet-300">SDL</span>
          <span>
            <span className="block font-display text-sm font-bold tracking-[0.18em] text-white">QUEUE & DRAW</span>
            <span className="block font-mono text-[9px] tracking-widest text-zinc-500">ORDER GENERATOR</span>
          </span>
        </Link>
        <Link href="/timer" className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[10px] tracking-widest text-violet-200">PROJECTOR ↗</Link>
      </header>

      <section className="mx-auto mt-9 max-w-7xl">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="panel rounded-3xl p-5 sm:p-8">
            <p className="font-mono text-[10px] tracking-[0.25em] text-violet-300">RANDOMIZED START ORDER</p>
            <h1 className="mt-2 font-display text-3xl font-black text-white sm:text-5xl">THE DRAW WHEEL</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
              Each spin randomly selects one team that has not been assigned yet.
              The result is appended to the end of the queue and becomes its official running order.
            </p>

            <div className="my-8 flex flex-col items-center">
              <div className="relative grid h-64 w-64 place-items-center sm:h-72 sm:w-72">
                <div className="absolute -top-2 left-1/2 z-10 -translate-x-1/2 border-x-[12px] border-t-[22px] border-x-transparent border-t-violet-300 drop-shadow-[0_4px_10px_rgba(167,139,250,0.5)]" />
                <div className={`wheel-disc absolute inset-0 rounded-full border-[10px] border-zinc-700 shadow-[0_20px_80px_rgba(0,0,0,0.55)] ${spinning ? "wheel-spinning" : ""}`} />
                <div className="absolute inset-5 rounded-full border border-white/10" />
                <div className="relative z-10 grid h-36 w-36 place-items-center rounded-full border border-violet-300/30 bg-[#15121e] text-center shadow-[0_0_60px_rgba(139,92,246,0.14)] sm:h-40 sm:w-40">
                  <div>
                    <span className="font-display text-3xl font-black text-violet-200">SDL</span>
                    <span className="mt-1 block font-mono text-[9px] tracking-[0.2em] text-zinc-500">{spinning ? "DRAWING…" : "RANDOM DRAW"}</span>
                  </div>
                </div>
              </div>
              <div className="mt-6 min-h-16 text-center">
                <p className="font-mono text-[9px] tracking-[0.22em] text-zinc-500">LATEST SELECTED TEAM</p>
                <p className="mt-2 font-display text-2xl font-black text-white">{selected || "—"}</p>
              </div>
              <button onClick={() => void spin()} disabled={spinning || available.length === 0} className="mt-2 w-full max-w-sm rounded-xl bg-violet-500 px-6 py-4 font-display text-sm font-black tracking-[0.18em] text-white shadow-[0_12px_40px_rgba(139,92,246,0.2)] transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-35">
                {spinning ? "SPINNING…" : available.length ? "SPIN · DRAW NEXT TEAM" : "ALL TEAMS ARE IN THE QUEUE"}
              </button>
              <p className="mt-3 font-mono text-[9px] tracking-widest text-zinc-600">{available.length} TEAM(S) AVAILABLE · {state?.queue.length ?? 0} DRAWN</p>
            </div>

            <form onSubmit={addTeam} className="border-t border-white/10 pt-6">
              <label htmlFor="team-name" className="font-mono text-[10px] tracking-[0.2em] text-zinc-400">ADD A TEAM</label>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input id="team-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter team name…" maxLength={100} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-violet-400/50" />
                <button disabled={saving || !name.trim()} className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-5 py-3 font-mono text-[10px] font-bold tracking-widest text-violet-200 disabled:opacity-35">{saving ? "SAVING…" : "+ ADD TEAM"}</button>
              </div>
            </form>
          </section>

          <aside className="flex flex-col gap-5">
            <section className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold tracking-[0.15em] text-white">OFFICIAL RUN QUEUE</h2>
                <span className="font-mono text-[10px] text-violet-200">{state?.queue.length ?? 0} TEAMS</span>
              </div>
              <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
                {state?.queue.map((entry) => (
                  <div key={entry.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-500/10 font-mono text-xs font-bold text-violet-200">{String(entry.position).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-zinc-200">{entry.team_name}</p>
                      <p className="font-mono text-[9px] tracking-widest text-zinc-600">QUEUE POSITION {entry.position}</p>
                    </div>
                    <span className={`rounded-full border px-2 py-1 font-mono text-[8px] tracking-widest ${entry.status === "finished" ? "border-white/10 text-zinc-500" : entry.status === "running" ? "border-violet-400/40 text-violet-200" : "border-white/10 text-zinc-400"}`}>{entry.status.toUpperCase()}</span>
                  </div>
                ))}
                {!state?.queue.length && <p className="py-10 text-center text-sm text-zinc-500">No queue yet. Add teams and start drawing.</p>}
              </div>
            </section>

            <section className="panel rounded-2xl p-5">
              <h2 className="font-display text-sm font-bold tracking-[0.15em] text-white">SCORING SETTINGS</h2>
              <form onSubmit={saveInterventionPenalty} className="mt-4">
                <label htmlFor="intervention-penalty" className="block font-mono text-[9px] tracking-[0.16em] text-zinc-500">INTERVENTION PENALTY · POINTS</label>
                <div className="mt-2 flex gap-2">
                  <input id="intervention-penalty" type="number" min="0" max="1000" value={penaltyValue} onChange={(event) => setPenaltyValue(event.target.value)} className="w-24 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-violet-400/50" />
                  <button disabled={saving} className="flex-1 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[9px] font-bold tracking-widest text-violet-200 disabled:opacity-40">SAVE PENALTY</button>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-zinc-500">Current value: −{state?.settings.intervention_penalty_points ?? 5} pts per intervention. Other scoring defaults come from the cahier des charges.</p>
              </form>
            </section>
          </aside>
        </div>

        {(notice || error) && <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm text-zinc-300">{notice || error}</div>}
      </section>
    </main>
  );
}
