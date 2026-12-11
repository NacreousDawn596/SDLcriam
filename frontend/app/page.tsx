import Image from "next/image";
import Link from "next/link";

const destinations = [
  { href: "/timer", number: "01", title: "PROJECTOR", description: "Live team, timer and score.", action: "OPEN BOARD" },
  { href: "/roulette", number: "02", title: "QUEUE & DRAW", description: "Add teams and randomize the running order.", action: "OPEN WHEEL" },
  { href: "/jury", number: "03", title: "JURY", description: "Validate phases and control each run.", action: "OPEN JURY" },
  { href: "/leaderboard", number: "04", title: "LEADERBOARD", description: "Competition standings and team results.", action: "VIEW RANKING" },
];

export default function Home() {
  return (
    <main className="home-screen min-h-screen px-5 py-7 sm:px-8 lg:px-12">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/sdl-mock-logo.jpg" alt="SDL" width={64} height={64} className="h-12 w-12 rounded-xl object-cover ring-1 ring-violet-300/30" priority />
          <span className="font-display text-sm font-bold tracking-[0.18em] text-white">SDL CONTROL</span>
        </Link>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[9px] tracking-[0.16em] text-zinc-400">LINE FOLLOWER</span>
      </header>

      <section className="mx-auto max-w-7xl pb-8 pt-16 sm:pt-24">
        <p className="mb-4 flex items-center gap-2 font-mono text-[10px] tracking-[0.24em] text-violet-300">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400 shadow-[0_0_12px_#a78bfa]" />
          COMPETITION CONTROL
        </p>
        <h1 className="max-w-5xl font-display text-5xl font-black leading-[0.95] tracking-tight text-white sm:text-7xl lg:text-8xl">
          ONE TRACK.<br /><span className="text-violet-300">ONE RUNNER.</span><br />ONE SCORE.
        </h1>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {destinations.map((item) => (
            <Link key={item.href} href={item.href} className="group home-destination panel flex min-h-56 flex-col rounded-2xl p-6 transition duration-200 hover:-translate-y-1 hover:border-violet-400/40">
              <span className="font-mono text-[10px] tracking-[0.2em] text-violet-300">{item.number} / SDL</span>
              <h2 className="mt-8 font-display text-2xl font-bold tracking-wide text-white">{item.title}</h2>
              <p className="mt-3 flex-1 text-sm leading-6 text-zinc-400">{item.description}</p>
              <span className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[9px] tracking-[0.16em] text-zinc-300">
                {item.action}<span className="text-violet-300 transition group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
