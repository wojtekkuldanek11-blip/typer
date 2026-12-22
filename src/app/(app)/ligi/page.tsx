"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ErrorBox, Flag, LeagueMark, PageHeader, Skeleton } from "@/components/ui";
import { usePoll } from "@/lib/hooks";
import { LEAGUE_BY_ID } from "@/lib/leagues";

type Item = { id: string; name: string; country: string; logo: string | null; active: boolean };

export default function LeaguesPage() {
  const { data, error } = usePoll<Item[]>("/api/leagues", 0);
  const list = [...(data ?? [])].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <>
      <PageHeader title="Ligi i puchary" sub="Tabele, terminarze i strony drużyn." />
      {error ? <ErrorBox>{error}</ErrorBox> : null}
      {!data && !error ? <Skeleton rows={6} /> : (
        <div className="space-y-7">{[false, true].map((cup) => (
          <section key={String(cup)}>
            <h2 className="section-title mb-3">{cup ? "Puchary krajowe" : "Ligi"}</h2>
        <ul className="stagger grid gap-3 sm:grid-cols-2">
          {list.filter((l) => !!LEAGUE_BY_ID[l.id]?.cup === cup).map((l) => (
            <li key={l.id}>
              <Link href={`/liga/${l.id}`} className="card card-hover group relative flex items-center gap-4 overflow-hidden p-4">
                <span className="pointer-events-none absolute -right-3 -top-4 opacity-[0.07] transition-all duration-500 group-hover:scale-110 group-hover:opacity-[0.16]" aria-hidden><LeagueMark name={l.name} logo={l.logo} size={104} /></span>
                <span className="grid h-14 w-14 flex-none place-items-center rounded-xl bg-panel2"><LeagueMark name={l.name} logo={l.logo} size={34} /></span>
                <span className="relative min-w-0 flex-1">
                  <span className="block truncate text-base font-extrabold">{l.name}</span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-mute"><Flag code={LEAGUE_BY_ID[l.id]?.flag} size={11} /> {l.country}</span>
                </span>
                <ChevronRight size={18} className="relative text-mute transition-transform group-hover:translate-x-1 group-hover:text-accent" />
              </Link>
            </li>
          ))}
        </ul>
          </section>
        ))}</div>
      )}
    </>
  );
}
