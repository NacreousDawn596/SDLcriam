"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSDLState } from "@/hooks/useSDLState";
import { sdlApi, type SDLTeam } from "@/lib/sdl";

const WHEEL_COLORS = [
  "#7545d8", "#342454", "#a77aef", "#50318b", "#8b5cf6", "#282039",
  "#c4b5fd", "#6141a3", "#9565df", "#40305d", "#b18af0", "#2d2440",
];

function wheelPoint(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: 400 + Math.cos(radians) * radius, y: 400 + Math.sin(radians) * radius };
}

function wheelSlicePath(index: number, count: number) {
  const step = 360 / count;
  const start = wheelPoint(-90 + index * step, 382);
  const end = wheelPoint(-90 + (index + 1) * step, 382);
  return "M 400 400 L " + start.x + " " + start.y +
    " A 382 382 0 " + (step > 180 ? 1 : 0) + " 1 " + end.x + " " + end.y + " Z";
}

function rotationForWinner(index: number, count: number, currentRotation: number) {
  // Slices are drawn clockwise from the 12 o'clock position. Calculate the
  // selected slice's actual center and rotate that center back to the needle.
  const pointerAngle = -90;
  const sliceSize = 360 / count;
  const sliceCenter = -90 + (index + 0.5) * sliceSize;
  const targetRotation = ((pointerAngle - sliceCenter) % 360 + 360) % 360;
  const currentOffset = ((currentRotation % 360) + 360) % 360;
  const correction = (targetRotation - currentOffset + 360) % 360;
  return currentRotation + 6 * 360 + correction;
}

function wheelLabel(name: string, count: number) {
  const max = count <= 5 ? 22 : count <= 10 ? 15 : count <= 18 ? 11 : count <= 30 ? 8 : 5;
  return name.length > max ? name.slice(0, max - 1) + "…" : name;
}

export default function QueuePage() {
  const { state, error, refresh } = useSDLState();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [announcementName, setAnnouncementName] = useState("");
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinWheelTeams, setSpinWheelTeams] = useState<SDLTeam[]>([]);
  const [notice, setNotice] = useState("");
  const [skippingId, setSkippingId] = useState<number | null>(null);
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
    setAnnouncementOpen(false);
    setSpinWheelTeams(wheelSnapshot);
    setSpinning(true);
    setNotice("");
    try {
      const drawn = await sdlApi.drawNext();
      const winnerIndex = wheelSnapshot.findIndex((team) => team.id === drawn.team_id);
      if (winnerIndex < 0) {
        await refresh();
        throw new Error("The queue changed during the draw. The wheel has been refreshed; spin again.");
      }
      setRotation(rotationForWinner(winnerIndex, wheelSnapshot.length, rotation));
      await new Promise((resolve) => window.setTimeout(resolve, 5350));
      setSelected(drawn.team_name);
      setAnnouncementName(drawn.team_name);
      setAnnouncementOpen(true);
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

  async function skipTeam(entryId: number) {
    if (skippingId !== null) return;
    setSkippingId(entryId);
    setNotice("");
    try {
      await sdlApi.skipQueue(entryId);
      await refresh();
      setNotice("Team skipped.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not skip the team.");
    } finally {
      setSkippingId(null);
    }
  }

  const labelFontSize = wheelTeams.length <= 5 ? 25 : wheelTeams.length <= 10 ? 19 : wheelTeams.length <= 18 ? 14 : 10;

  return (
    <main className="roulette-screen flex flex-col gap-3 px-3 py-3 sm:px-4 lg:px-5">
      <header className="roulette-header mx-auto flex w-full max-w-[1900px] shrink-0 items-center justify-between gap-3">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <Image src="/sdl-mock-logo.jpg" alt="SDL" width={48} height={48} className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-violet-300/30" priority />
          <span className="min-w-0">
            <span className="block truncate font-display text-sm font-bold tracking-[0.16em] text-white">QUEUE & DRAW</span>
            <span className="block font-mono text-[9px] tracking-widest text-zinc-500">COMPETITION CONTROL</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-[9px] tracking-[0.16em] text-zinc-500 sm:inline">SUİVEUR DE LIGNE</span>
          <Link href="/leaderboard" className="rounded-lg border border-sky-300/25 bg-sky-300/[0.06] px-3 py-2 font-mono text-[9px] font-bold tracking-widest text-sky-100">LEADERBOARD ↗</Link>
          <Link href="/timer" className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[9px] font-bold tracking-widest text-violet-200">LIVE BOARD ↗</Link>
        </div>
      </header>

      <section className="roulette-layout mx-auto grid w-full max-w-[1900px]">
        <section className="roulette-mainpanel panel rounded-2xl p-3 sm:p-4">
          <div className="roulette-mainhead flex shrink-0 items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-[0.24em] text-violet-300">RANDOMIZED START ORDER</p>
              <h1 className="mt-0.5 truncate font-display text-xl font-black leading-tight text-white sm:text-2xl">THE DRAW WHEEL</h1>
            </div>
            <div className="roulette-winner min-w-0 rounded-xl border border-violet-300/25 bg-violet-500/[0.09] px-3 py-2 text-right">
              <p className="font-mono text-[8px] tracking-[0.2em] text-violet-200/75">{spinning ? "THE WHEEL IS DECIDING" : selected ? "SELECTED UNDER THE NEEDLE" : "LATEST SELECTED TEAM"}</p>
              <p aria-live="polite" className="mt-0.5 max-w-[38vw] truncate font-display text-lg font-black leading-tight text-white sm:text-2xl">
                {spinning ? "GOOD LUCK!" : selected || "READY"}
              </p>
            </div>
          </div>

          <div className="roulette-wheel-region">
            <div className="wheel-stage relative mx-auto aspect-square">
              <svg
                viewBox="0 0 800 800"
                role="img"
                aria-label={wheelTeams.length ? "Selection wheel with " + wheelTeams.map((team) => team.name).join(", ") : "Empty selection wheel"}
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
                  className={spinning ? "wheel-rotor wheel-rotor-spinning" : "wheel-rotor"}
                  style={{ transform: "rotate(" + rotation + "deg)" }}
                  filter="url(#wheelShadow)"
                >
                  <circle cx="400" cy="400" r="390" fill="#17121f" stroke="#4b3b65" strokeWidth="15" />
                  {wheelTeams.length === 0 ? (
                    <>
                      <circle cx="400" cy="400" r="382" fill="#211a2c" stroke="#8063aa" strokeWidth="3" strokeDasharray="12 12" />
                      <text x="400" y="225" textAnchor="middle" fontSize="28" fontWeight="800" fill="#c4b5fd">ADD TEAMS</text>
                    </>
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
                          <path d={wheelSlicePath(index, wheelTeams.length)} fill={WHEEL_COLORS[index % WHEEL_COLORS.length]} stroke="#f4eaff" strokeOpacity="0.78" strokeWidth="4" />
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
                  <circle cx="400" cy="400" r="118" fill="url(#wheelHub)" stroke="#d8c4ff" strokeWidth="8" />
                  <circle cx="400" cy="400" r="99" fill="none" stroke="#8b5cf6" strokeOpacity="0.45" strokeWidth="2" />
                  <text x="400" y="390" textAnchor="middle" fontSize="52" fontWeight="900" letterSpacing="2" fill="#ffffff">SDL</text>
                  <text x="400" y="430" textAnchor="middle" fontSize="14" fontWeight="700" letterSpacing="4" fill="#c4b5fd">{spinning ? "SPINNING" : "DRAW"}</text>
                </g>
                <circle cx="400" cy="400" r="396" fill="none" stroke="#c4b5fd" strokeOpacity="0.28" strokeWidth="5" />
              </svg>
              <svg viewBox="0 0 100 118" aria-hidden="true" className="wheel-pointer absolute left-1/2 top-[-1.5%] z-20 h-[15%] w-[14%] -translate-x-1/2 overflow-visible">
                <path d="M50 112 L7 12 Q50 -4 93 12 Z" fill="#fb7185" stroke="#fff1f2" strokeWidth="5" strokeLinejoin="round" />
                <path d="M50 101 L25 24 L75 24 Z" fill="#be123c" opacity="0.65" />
                <circle cx="50" cy="13" r="8" fill="#fff1f2" stroke="#be123c" strokeWidth="3" />
              </svg>
            </div>
          </div>

          <div className="roulette-mainfoot flex shrink-0 items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[9px] font-bold tracking-[0.17em] text-zinc-400">{wheelTeams.length} ON WHEEL <span className="text-zinc-600">·</span> {state?.queue.length ?? 0} DRAWN</p>
              <p className="mt-1 font-mono text-[8px] tracking-widest text-zinc-600">THE NEEDLE MARKS THE SERVER-SELECTED TEAM</p>
            </div>
            <button
              onClick={() => void spin()}
              disabled={spinning || available.length === 0}
              className="roulette-spin-button shrink-0 rounded-xl bg-violet-500 px-5 font-display text-sm font-black tracking-[0.14em] text-white shadow-[0_10px_35px_rgba(139,92,246,0.25)] transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-35 sm:px-8 sm:text-base"
            >
              {spinning ? "SPINNING…" : available.length ? "⟳  SPIN THE WHEEL" : "DRAW COMPLETE"}
            </button>
          </div>
        </section>

        <aside className="roulette-sidebar">
          <section className="roulette-queue panel rounded-2xl p-3">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2">
              <h2 className="font-display text-xs font-bold tracking-[0.14em] text-white">OFFICIAL RUN QUEUE</h2>
              <span className="rounded-md bg-violet-500/10 px-2 py-1 font-mono text-[9px] text-violet-200">{state?.queue.length ?? 0} TEAMS</span>
            </div>
            <div className="roulette-queue-list mt-2">
              {state?.queue.map((entry) => (
                <div key={entry.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.025] px-2 py-1.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-violet-500/10 font-mono text-[9px] font-bold text-violet-200">{String(entry.position).padStart(2, "0")}</span>
                  <p className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{entry.team_name}</p>
                  {entry.status === "waiting" ? (
                    <button onClick={() => void skipTeam(entry.id)} disabled={skippingId !== null} className="shrink-0 rounded-md border border-white/10 px-2 py-1 font-mono text-[7px] tracking-wider text-zinc-500 hover:border-rose-300/30 hover:text-rose-200 disabled:opacity-30">{skippingId === entry.id ? "…" : "SKIP"}</button>
                  ) : (
                    <span className={"shrink-0 font-mono text-[7px] tracking-wider " + (entry.status === "finished" ? "text-zinc-600" : entry.status === "running" ? "text-violet-200" : "text-rose-200")}>{entry.status === "finished" ? "DONE" : entry.status === "running" ? "LIVE" : "SKIPPED"}</span>
                  )}
                </div>
              ))}
              {!state?.queue.length && <p className="py-5 text-center text-xs text-zinc-500">No teams drawn yet.</p>}
            </div>
          </section>

          <section className="roulette-tools panel rounded-2xl p-3">
            <form onSubmit={addTeam} className="border-b border-white/10 pb-3">
              <label htmlFor="team-name" className="font-mono text-[9px] font-bold tracking-[0.16em] text-zinc-400">ADD TO THE WHEEL</label>
              <div className="mt-2 flex gap-2">
                <input id="team-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Team name…" maxLength={100} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none placeholder:text-zinc-600 focus:border-violet-400/50" />
                <button disabled={saving || !name.trim()} className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 font-mono text-[9px] font-bold tracking-wider text-violet-200 disabled:opacity-35">{saving ? "…" : "ADD +"}</button>
              </div>
            </form>
            <form onSubmit={saveInterventionPenalty} className="pt-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="intervention-penalty" className="font-mono text-[8px] tracking-[0.12em] text-zinc-500">INTERVENTION PENALTY</label>
                <span className="font-mono text-[8px] text-zinc-600">POINTS</span>
              </div>
              <div className="mt-2 flex gap-2">
                <input id="intervention-penalty" type="number" min="0" max="1000" value={penaltyValue} onChange={(event) => setPenaltyValue(event.target.value)} className="w-20 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-violet-400/50" />
                <button disabled={saving} className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-[8px] font-bold tracking-widest text-zinc-300 disabled:opacity-40">SAVE · CURRENT −{state?.settings.intervention_penalty_points ?? 5} PTS</button>
              </div>
            </form>
          </section>
          {(notice || error) && <div role="status" className="roulette-notice rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] leading-4 text-zinc-300">{notice || error}</div>}
        </aside>
      </section>

      {announcementOpen && announcementName && (
        <div className="winner-announcement" role="dialog" aria-modal="true" aria-labelledby="winner-announcement-name">
          <div className="winner-announcement-confetti" aria-hidden="true">
            <span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
          </div>
          <section className="winner-announcement-card">
            <div className="winner-announcement-emblem" aria-hidden="true">
              <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
                <path d="M32 5L39.2 21.4L57 23.3L43.8 35.4L47.5 53L32 43.8L16.5 53L20.2 35.4L7 23.3L24.8 21.4L32 5Z" fill="currentColor" />
              </svg>
            </div>
            <p className="winner-announcement-kicker">THE WHEEL HAS SPOKEN</p>
            <p className="winner-announcement-label">NEXT TEAM UP</p>
            <h2 id="winner-announcement-name" className="winner-announcement-name">{announcementName}</h2>
            <p className="winner-announcement-subtitle">GET READY ON THE STARTING LINE</p>
            <button
              autoFocus
              onClick={() => setAnnouncementOpen(false)}
              className="winner-announcement-dismiss"
            >
              CONTINUE · BACK TO THE WHEEL
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
