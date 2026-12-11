"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { sdlApi, type SDLTeam } from "@/lib/sdl";

const WHEEL_COLORS = [
  "#7545d8",
  "#342454",
  "#a77aef",
  "#50318b",
  "#8b5cf6",
  "#282039",
  "#c4a5ff",
  "#6141a3",
  "#9565df",
  "#40305d",
  "#b18af0",
  "#2d2440",
];

function wheelPoint(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: 400 + Math.cos(radians) * radius,
    y: 400 + Math.sin(radians) * radius,
  };
}

function wheelSlicePath(index: number, count: number) {
  if (count === 1) return "";
  const step = 360 / count;
  const start = wheelPoint(-90 + index * step, 382);
  const end = wheelPoint(-90 + (index + 1) * step, 382);
  const largeArc = step > 180 ? 1 : 0;
  return "M 400 400 L " + start.x + " " + start.y +
    " A 382 382 0 " + largeArc + " 1 " + end.x + " " + end.y + " Z";
}

function wheelLabel(name: string, count: number) {
  const max = count <= 5 ? 22 : count <= 10 ? 15 : count <= 18 ? 11 : 8;
  return name.length > max ? name.slice(0, max - 1) + "…" : name;
}

export default function QueuePage() {
  const { state, error, refresh } = useSDLState();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinWheelTeams, setSpinWheelTeams] = useState<SDLTeam[]>([]);
  const [notice, setNotice] = useState("");
  const [penaltyValue, setPenaltyValue] = useState("5");
  const queuedIds = useMemo(() => new Set(state?.queue.map((entry) => entry.team_id) ?? []), [state?.queue]);
  const available = state?.teams.filter((team) => !queuedIds.has(team.id)) ?? [];
  const wheelTeams = spinning ? spinWheelTeams : available;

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
      setNotice(trimmed + " added to the wheel.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not add the team.");
    } finally {
      setSaving(false);
    }
  }

  async function spin() {
    if (spinning || available.length === 0) return;

    const wheelSnapshot = [...available];
    setSpinWheelTeams(wheelSnapshot);
    setSpinning(true);
    setNotice("");

    try {
      // The server remains the source of truth for the draw. The wheel animates
      // the exact team returned by the API, rather than choosing a visual-only winner.
      const drawn = await sdlApi.drawNext();
      const winnerIndex = wheelSnapshot.findIndex((team) => team.id === drawn.team_id);

      if (winnerIndex < 0) {
        await refresh();
        throw new Error("The queue changed during the draw. The wheel has been refreshed; spin again.");
      }

      const segmentSize = 360 / wheelSnapshot.length;
      const winnerCenter = (winnerIndex + 0.5) * segmentSize;
      const desiredRotation = (360 - (winnerCenter % 360)) % 360;
      const currentRotation = ((rotation % 360) + 360) % 360;
      const alignment = (desiredRotation - currentRotation + 360) % 360;
      const fullTurns = 6;
      setRotation(rotation + fullTurns * 360 + alignment);

      await new Promise((resolve) => window.setTimeout(resolve, 5350));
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

  const labelFontSize = wheelTeams.length <= 5 ? 25 : wheelTeams.length <= 10 ? 19 : wheelTeams.length <= 18 ? 14 : 10;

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
              Every team waiting to run gets its own slice. Spin to select the next runner;
              the needle points to the team selected by the server and adds it to the official queue.
            </p>

            <div className="mx-auto mt-7 w-full max-w-[700px]">
              <div className="wheel-result mb-5 rounded-2xl border border-violet-300/25 bg-gradient-to-r from-violet-500/10 via-violet-400/[0.08] to-fuchsia-500/10 px-5 py-4 text-center shadow-[0_12px_50px_rgba(139,92,246,0.08)]">
                <p className="font-mono text-[10px] tracking-[0.28em] text-violet-200/75">
                  {spinning ? "THE WHEEL IS DECIDING" : selected ? "SELECTED UNDER THE NEEDLE" : "LATEST SELECTED TEAM"}
                </p>
                <p aria-live="polite" className="mt-2 break-words font-display text-2xl font-black text-white sm:text-4xl">
                  {spinning ? "GOOD LUCK!" : selected || "READY FOR THE FIRST DRAW"}
                </p>
              </div>

              <div className="wheel-stage relative mx-auto aspect-square w-full">
                <svg
                  viewBox="0 0 800 800"
                  role="img"
                  aria-label={wheelTeams.length ? "Spinning selection wheel with " + wheelTeams.map((team) => team.name).join(", ") : "Empty selection wheel"}
                  className="h-full w-full overflow-visible"
                >
                  <defs>
                    <radialGradient id="wheelHub" cx="35%" cy="28%" r="80%">
                      <stop offset="0%" stopColor="#292039" />
                      <stop offset="100%" stopColor="#100d17" />
                    </radialGradient>
                    <filter id="wheelShadow" x="-30%" y="-30%" width="160%" height="160%">
                      <feDropShadow dx="0" dy="18" stdDeviation="18" floodColor="#000000" floodOpacity="0.55" />
                    </filter>
                  </defs>

                  <g
                    style={{
                      transform: "rotate(" + rotation + "deg)",
                      transformOrigin: "400px 400px",
                      transition: spinning ? "transform 5.2s cubic-bezier(0.10, 0.78, 0.12, 1)" : "none",
                    }}
                    filter="url(#wheelShadow)"
                  >
                    <circle cx="400" cy="400" r="390" fill="#17121f" stroke="#4b3b65" strokeWidth="15" />
                    {wheelTeams.length === 0 ? (
                      <circle cx="400" cy="400" r="382" fill="#211a2c" stroke="#8063aa" strokeWidth="3" strokeDasharray="12 12" />
                    ) : wheelTeams.length === 1 ? (
                      <>
                        <circle cx="400" cy="400" r="382" fill={WHEEL_COLORS[0]} stroke="#f4eaff" strokeWidth="5" />
                        <text x="400" y="185" textAnchor="middle" dominantBaseline="middle" fontSize="30" fontWeight="800" fill="#ffffff" stroke="#28183e" strokeWidth="5" paintOrder="stroke">
                          {wheelLabel(wheelTeams[0].name, 1)}
                        </text>
                      </>
                    ) : (
                      wheelTeams.map((team, index) => {
                        const step = 360 / wheelTeams.length;
                        const midpoint = -90 + (index + 0.5) * step;
                        const label = wheelPoint(midpoint, 245);
                        return (
                          <g key={team.id}>
                            <path
                              d={wheelSlicePath(index, wheelTeams.length)}
                              fill={WHEEL_COLORS[index % WHEEL_COLORS.length]}
                              stroke="#f4eaff"
                              strokeOpacity="0.78"
                              strokeWidth="4"
                            />
                            {step >= 5 && (
                              <text
                                x={label.x}
                                y={label.y}
                                textAnchor="middle"
                                dominantBaseline="middle"
                                fontSize={labelFontSize}
                                fontWeight="800"
                                letterSpacing="0.2"
                                fill="#ffffff"
                                stroke="#21162f"
                                strokeWidth="4"
                                paintOrder="stroke"
                              >
                                <title>{team.name}</title>
                                {wheelLabel(team.name, wheelTeams.length)}
                              </text>
                            )}
                          </g>
                        );
                      })
                    )}

                    {wheelTeams.length === 0 && (
                      <text x="400" y="225" textAnchor="middle" fontSize="28" fontWeight="800" fill="#c4b5fd">
                        ADD TEAMS
                      </text>
                    )}

                    <circle cx="400" cy="400" r="118" fill="url(#wheelHub)" stroke="#d8c4ff" strokeWidth="8" />
                    <circle cx="400" cy="400" r="99" fill="none" stroke="#8b5cf6" strokeOpacity="0.45" strokeWidth="2" />
                    <text x="400" y="390" textAnchor="middle" fontSize="52" fontWeight="900" letterSpacing="2" fill="#ffffff">SDL</text>
                    <text x="400" y="430" textAnchor="middle" fontSize="14" fontWeight="700" letterSpacing="4" fill="#c4b5fd">
                      {spinning ? "SPINNING" : "DRAW"}
                    </text>
                  </g>

                  <circle cx="400" cy="400" r="396" fill="none" stroke="#c4b5fd" strokeOpacity="0.28" strokeWidth="5" />
                </svg>

                <svg
                  viewBox="0 0 100 118"
                  aria-hidden="true"
                  className="wheel-pointer absolute left-1/2 top-[-1.5%] z-20 h-[15%] w-[14%] -translate-x-1/2 overflow-visible"
                >
                  <path d="M50 112 L7 12 Q50 -4 93 12 Z" fill="#fb7185" stroke="#fff1f2" strokeWidth="5" strokeLinejoin="round" />
                  <path d="M50 101 L25 24 L75 24 Z" fill="#be123c" opacity="0.65" />
                  <circle cx="50" cy="13" r="8" fill="#fff1f2" stroke="#be123c" strokeWidth="3" />
                </svg>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] tracking-widest text-zinc-500">
                <span>{wheelTeams.length} NAME{wheelTeams.length === 1 ? "" : "S"} ON THE WHEEL</span>
                <span className="text-violet-300">● NEEDLE = SELECTED TEAM</span>
              </div>

              <button
                onClick={() => void spin()}
                disabled={spinning || available.length === 0}
                className="mt-6 w-full rounded-xl bg-violet-500 px-6 py-5 font-display text-base font-black tracking-[0.18em] text-white shadow-[0_12px_40px_rgba(139,92,246,0.28)] transition hover:-translate-y-0.5 hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-35 sm:text-lg"
              >
                {spinning ? "WHEEL SPINNING…" : available.length ? "⟳  SPIN THE WHEEL" : "ALL TEAMS ARE IN THE QUEUE"}
              </button>
              <p className="mt-3 text-center font-mono text-[9px] tracking-widest text-zinc-600">
                {available.length} TEAM(S) WAITING · {state?.queue.length ?? 0} ALREADY DRAWN
              </p>
            </div>

            <form onSubmit={addTeam} className="mt-8 border-t border-white/10 pt-6">
              <label htmlFor="team-name" className="font-mono text-[10px] tracking-[0.2em] text-zinc-400">ADD A TEAM — IT APPEARS ON THE WHEEL</label>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input id="team-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter team name…" maxLength={100} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-violet-400/50" />
                <button disabled={saving || !name.trim()} className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-5 py-3 font-mono text-[10px] font-bold tracking-widest text-violet-200 disabled:opacity-35">{saving ? "SAVING…" : "+ ADD TO WHEEL"}</button>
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
                    <span className={"rounded-full border px-2 py-1 font-mono text-[8px] tracking-widest " + (entry.status === "finished" ? "border-white/10 text-zinc-500" : entry.status === "running" ? "border-violet-400/40 text-violet-200" : "border-white/10 text-zinc-400")}>{entry.status.toUpperCase()}</span>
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

        {(notice || error) && <div role="status" className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm text-zinc-300">{notice || error}</div>}
      </section>
    </main>
  );
}
