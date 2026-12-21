"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Pencil, Plus, Swords, Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { Empty, ErrorBox, PageHeader, Skeleton } from "@/components/ui";
import { Avatar } from "@/components/group-ui";
import { postJson, usePoll } from "@/lib/hooks";
import type { GroupListItem } from "@/lib/group-types";

export default function GroupsPage() {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Groups />
    </Suspense>
  );
}

function Groups() {
  const router = useRouter();
  const sp = useSearchParams();
  const { toast } = useApp();
  const list = usePoll<{ groups: GroupListItem[] }>("/api/groups", 0);
  const profile = usePoll<{ nick: string }>("/api/profile", 0);
  const [name, setName] = useState("");
  const [code, setCode] = useState(sp.get("kod") ?? "");
  const [busy, setBusy] = useState(false);
  const [nick, setNick] = useState("");
  const [editNick, setEditNick] = useState(false);
  useEffect(() => setNick(profile.data?.nick ?? ""), [profile.data]);

  const act = async (body: object, ok: string) => {
    setBusy(true);
    const res = await postJson<{ id: string }>("/api/groups", body);
    setBusy(false);
    if (!res.ok) return toast(res.data.error ?? "Nie udało się", "err");
    toast(ok, "ok");
    router.push(`/grupy/${res.data.id}`);
  };

  const saveNick = async () => {
    const res = await postJson("/api/profile", { nick });
    if (!res.ok) return toast(res.data.error ?? "Nie udało się", "err");
    toast("Nick zapisany", "ok");
    setEditNick(false);
    profile.reload();
  };

  const groups = list.data?.groups ?? [];

  return (
    <>
      <PageHeader title="Grupy" sub="Typuj ze znajomymi: wspólna tabela, wyzwania i podgląd kuponów." />

      <div className="card card-pad mb-5 flex flex-wrap items-center gap-3">
        <Avatar nick={profile.data?.nick || "?"} size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-mute">Twój nick w grupach</div>
          {editNick ? (
            <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); saveNick(); }}>
              <input className="input max-w-[240px]" value={nick} maxLength={24} onChange={(e) => setNick(e.target.value)} autoFocus />
              <button className="btn-primary">Zapisz</button>
            </form>
          ) : (
            <div className="text-lg font-extrabold">{profile.data?.nick || "…"}</div>
          )}
        </div>
        {!editNick ? <button className="btn-ghost" onClick={() => setEditNick(true)}><Pencil size={15} /> Zmień</button> : null}
      </div>

      {list.error ? <ErrorBox>{list.error.includes("groups") ? "Grupy nie są jeszcze włączone w bazie – uruchom plik supabase/grupy.sql w Supabase (SQL Editor)." : list.error}</ErrorBox> : null}

      {!list.data && !list.error ? <Skeleton rows={2} /> : groups.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/grupy/${g.id}`} className="card group flex items-center gap-4 p-4 transition-colors hover:border-mute/40">
                <span className="flex -space-x-2">
                  {g.nicks.slice(0, 4).map((n, i) => <span key={i} className="rounded-full ring-2 ring-panel"><Avatar nick={n} size={34} /></span>)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-extrabold">{g.name}</span>
                  <span className="mt-0.5 flex items-center gap-3 text-xs text-mute">
                    <span className="flex items-center gap-1"><Users size={13} /> {g.members}</span>
                    {g.openChallenges ? <span className="flex items-center gap-1 text-accent"><Swords size={13} /> {g.openChallenges} {g.openChallenges === 1 ? "wyzwanie trwa" : "wyzwania trwają"}</span> : null}
                  </span>
                </span>
                <ChevronRight size={18} className="text-mute transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      ) : list.data ? (
        <Empty>Nie masz jeszcze grupy. Załóż ją i wyślij bratu kod albo dołącz do istniejącej.</Empty>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <form className="card card-pad" onSubmit={(e) => { e.preventDefault(); act({ action: "create", name }, "Grupa założona"); }}>
          <h2 className="section-title flex items-center gap-2"><Plus size={18} className="text-accent" /> Załóż grupę</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Dostaniesz kod, który wyślesz znajomym.</p>
          <label className="label" htmlFor="gname">Nazwa grupy</label>
          <input id="gname" className="input" placeholder="np. Rodzinka" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary mt-3 w-full" disabled={busy || name.trim().length < 2}>Załóż grupę</button>
        </form>
        <form className="card card-pad" onSubmit={(e) => { e.preventDefault(); act({ action: "join", code }, "Dołączono do grupy"); }}>
          <h2 className="section-title flex items-center gap-2"><Users size={18} className="text-accent" /> Dołącz kodem</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Kod ma 6 znaków – poproś o niego założyciela grupy.</p>
          <label className="label" htmlFor="gcode">Kod zaproszenia</label>
          <input id="gcode" className="input num uppercase tracking-[0.3em]" placeholder="A1B2C3" value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn-primary mt-3 w-full" disabled={busy || code.trim().length < 4}>Dołącz</button>
        </form>
      </div>
    </>
  );
}
