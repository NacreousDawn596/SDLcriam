import Link from "next/link";

const destinations = [
  {
    href: "/timer",
    number: "01",
    title: "PROJECTOR",
    description: "Live runner, chronometer, score, phases and queue — designed for the big screen.",
    action: "OPEN LIVE BOARD",
  },
  {
    href: "/roulette",
    number: "02",
    title: "QUEUE & DRAW",
    description: "Add teams, spin the wheel and build the running order one draw at a time.",
    action: "MANAGE QUEUE",
  },
  {
    href: "/jury",
    number: "03",
    title: "JURY PHONE",
    description: "A touch-first control panel for the five phases, obstacle reward and interventions.",
    action: "OPEN JURY PANEL",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen px-5 py-8 sm:px-8 lg:px-12">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-400/30 bg-violet-500/10 font-display text-sm font-black text-violet-300">SDL</span>
          <span className="font-display text-sm font-bold tracking-[0.2em] text-white">CONTROL SYSTEM</span>
        </Link>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[10px] tracking-[0.2em] text-zinc-400">SUİVEUR DE LIGNE</span>
      </header>

      <section className="mx-auto max-w-7xl pb-8 pt-20 sm:pt-28">
        <p className="mb-5 flex items-center gap-2 font-mono text-[11px] tracking-[0.28em] text-violet-300">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400 shadow-[0_0_12px_#a78bfa]" />
          COMPETITION OPERATIONS
        </p>
        <h1 className="max-w-5xl font-display text-5xl font-black leading-[0.98] tracking-tight text-white sm:text-7xl lg:text-8xl">
          ONE TRACK.<br />
          <span className="text-violet-300">ONE RUNNER.</span><br />
          ONE SCORE.
        </h1>
        <p className="mt-7 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">
          A real-time control room for line-following robot competitions. Draw the queue,
          run teams one at a time, and keep every point visible to the jury and audience.
        </p>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {destinations.map((item) => (
            <Link key={item.href} href={item.href} className="group panel flex min-h-64 flex-col rounded-2xl p-6 transition duration-200 hover:-translate-y-1 hover:border-violet-400/40 hover:bg-zinc-900">
              <span className="font-mono text-xs tracking-[0.22em] text-violet-300">{item.number} / SDL</span>
              <h2 className="mt-8 font-display text-2xl font-bold tracking-wide text-white">{item.title}</h2>
              <p className="mt-3 flex-1 text-sm leading-6 text-zinc-400">{item.description}</p>
              <span className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[10px] tracking-[0.18em] text-zinc-300">
                {item.action}<span className="text-violet-300 transition group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-white/10 py-6 font-mono text-[10px] tracking-[0.18em] text-zinc-600">
        <span>SDL · LINE FOLLOWER EVENT CONTROL</span>
        <span>MAX RUN TIME · 10:00</span>
      </footer>
    </main>
  );
}
