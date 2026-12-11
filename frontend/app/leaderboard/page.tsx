"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sdlApi } from "@/lib/sdl";
import type { SDLLeaderboardEntry } from "@/lib/sdl";

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<SDLLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const data = await sdlApi.getLeaderboard();
        if (alive) { setEntries(data); setError(""); }
      } catch (caught) {
        if (alive) setError(caught instanceof Error ? caught.message : "Could not load standings.");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 3000);
    return () => { alive = false; window.clearInterval(interval); };
  }, []);

  const podium = entries.slice(0, 3);
  const others = entries.slice(3);
  const statusLabel = (status: SDLLeaderboardEntry["status"]) => ({
    not_started: "NOT STARTED",
    running: "LIVE",
    paused: "PAUSED",
    completed: "FINISHED",
    time_limit: "TIME LIMIT",
  })[status];

  return (
    <main className="leaderboard-screen min-h-screen px-4 py-6 sm:px-7 lg:px-12">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/sdl-mock-logo.jpg" alt="SDL" width={52} height={52} className="h-11 w-11 rounded-xl object-cover ring-1 ring-sky-300/30" priority />
          <span className="font-display text-sm font-bold tracking-[0.16em] text-white">SDL CONTROL</span>
        </Link>
        <nav className="flex flex-wrap justify-end gap-2">
          <Link href="/timer" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] tracking-widest text-slate-300 hover:border-sky-300/40">PROJECTOR</Link>
          <Link href="/roulette" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] tracking-widest text-slate-300 hover:border-sky-300/40">QUEUE</Link>
          <Link href="/jury" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] tracking-widest text-slate-300 hover:border-sky-300/40">JURY</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-7xl pb-12 pt-10 sm:pt-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.24em] text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_12px_#7dd3fc]" />
              COMPETITION STANDINGS
            </p>
            <h1 className="font-display text-4xl font-black tracking-tight text-white sm:text-6xl">LEADERBOARD<span className="text-sky-300">.</span></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Every team. Every point. One table to own the track.</p>
          </div>
          <div className="rounded-xl border border-sky-300/20 bg-sky-300/[0.06] px-4 py-3 font-mono text-[9px] tracking-[0.16em] text-sky-100">
            <span className="text-slate-500">REGISTERED TEAMS</span>
            <strong className="ml-3 text-xl tabular-nums">{entries.length}</strong>
          </div>
        </div>

        {error && <div role="status" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-300/5 px-4 py-3 text-sm text-rose-100">{error}</div>}

        <div className="leaderboard-hero relative overflow-hidden rounded-[28px] p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-sky-200/10" />
          <div className="pointer-events-none absolute -right-2 -top-12 h-48 w-48 rounded-full border border-sky-200/10" />
          <div className="relative">
            <div className="mb-6 flex items-center justify-between">
              <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-sky-200/75">THE PODIUM</p>
              <span className="font-mono text-[8px] tracking-widest text-slate-500">LIVE · AUTO REFRESH 3S</span>
            </div>
            {loading && entries.length === 0 ? (
              <div className="py-16 text-center font-mono text-xs tracking-widest text-slate-400">LOADING STANDINGS…</div>
            ) : podium.length === 0 ? (
              <div className="py-16 text-center">
                <p className="font-display text-2xl font-bold text-white">No teams yet.</p>
                <p className="mt-2 text-sm text-slate-400">Draw teams from the queue page to get the competition started.</p>
                <Link href="/roulette" className="mt-5 inline-flex rounded-xl border border-sky-300/30 bg-sky-300/10 px-5 py-3 font-mono text-[10px] tracking-widest text-sky-100">OPEN QUEUE ↗</Link>
              </div>
            ) : (
              <div className="grid items-end gap-3 md:grid-cols-3">
                {[podium[1], podium[0], podium[2]].filter((entry): entry is SDLLeaderboardEntry => Boolean(entry)).map((entry) => {
                  const first = entry.rank === 1;
                  return (
                    <div key={entry.team_id} className={"leaderboard-stat flex min-h-44 flex-col items-center justify-center rounded-2xl px-4 py-5 text-center " + (first ? "order-first md:order-none md:min-h-56" : "md:min-h-44")}>
                      <span className={"mb-3 grid h-10 w-10 place-items-center rounded-full font-display text-lg font-black " + (first ? "leaderboard-medal" : "border border-sky-200/20 bg-sky-200/5 text-sky-100")}>{entry.rank}</span>
                      <p className="max-w-full break-words font-display text-lg font-bold text-white sm:text-xl">{entry.team_name}</p>
                      <p className="mt-2 font-mono text-[9px] tracking-[0.16em] text-slate-400">{statusLabel(entry.status)}</p>
                      <p className={"mt-3 font-display text-4xl font-black tabular-nums " + (first ? "text-amber-200" : "text-sky-100")}>{entry.score}<span className="ml-1 text-[9px] font-semibold tracking-widest">PTS</span></p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {others.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="font-display text-sm font-bold tracking-[0.14em] text-white">THE GRID</h2>
              <span className="font-mono text-[9px] text-slate-500">{entries.length} TEAMS</span>
            </div>
            <div className="space-y-2">
              {others.map((entry) => (
                <div key={entry.team_id} className="leaderboard-row flex flex-wrap items-center gap-3 rounded-2xl px-4 py-4 sm:px-5">
                  <span className="w-9 font-mono text-sm font-bold tabular-nums text-slate-400">#{String(entry.rank).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-bold text-white">{entry.team_name}</p>
                    <p className="mt-1 font-mono text-[8px] tracking-[0.13em] text-slate-500">{statusLabel(entry.status)} · {entry.completed_phases.length}/5 PHASES</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-black tabular-nums text-sky-100">{entry.score}</p>
                    <p className="font-mono text-[8px] tracking-widest text-slate-500">POINTS</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {podium.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="font-display text-sm font-bold tracking-[0.14em] text-white">FULL STANDINGS</h2>
              <span className="font-mono text-[9px] text-slate-500">TIEBREAK: PHASES COMPLETED · TIME</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-sky-200/10">
              <div className="grid grid-cols-[52px_minmax(0,1fr)_90px_110px] gap-3 bg-[#0b2039] px-4 py-3 font-mono text-[8px] tracking-[0.15em] text-slate-400 sm:grid-cols-[70px_minmax(0,1fr)_120px_140px]">
                <span>RANK</span><span>TEAM</span><span className="text-right">PHASES</span><span className="text-right">SCORE</span>
              </div>
              {entries.map((entry) => (
                <div key={entry.team_id} className={"grid grid-cols-[52px_minmax(0,1fr)_90px_110px] items-center gap-3 border-t border-sky-100/[0.06] px-4 py-3.5 sm:grid-cols-[70px_minmax(0,1fr)_120px_140px] " + (entry.rank === 1 ? "bg-sky-300/[0.07]" : "bg-[#0a1b30]/75")}>
                  <span className="font-mono text-xs tabular-nums text-slate-400">#{entry.rank}</span>
                  <span className="min-w-0 truncate font-semibold text-slate-100">{entry.team_name}</span>
                  <span className="text-right font-mono text-xs tabular-nums text-slate-400">{entry.completed_phases.length}/5</span>
                  <span className="text-right font-display text-lg font-black tabular-nums text-sky-100">{entry.score}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-sky-100/10 pt-5 font-mono text-[8px] tracking-[0.16em] text-slate-500">
          <span>SDL · LINE FOLLOWER COMPETITION</span>
          <Link href="/" className="text-sky-200 hover:text-white">BACK TO CONTROL ↗</Link>
        </footer>
      </section>
    </main>
  );
}
