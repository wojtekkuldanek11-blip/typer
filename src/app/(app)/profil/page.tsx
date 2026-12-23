"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { useApp } from "@/components/providers";
import { AvatarPicker, ProfileView } from "@/components/profile-ui";
import { ErrorBox, Skeleton } from "@/components/ui";
import { postJson, usePoll } from "@/lib/hooks";
import { useBets } from "@/lib/useData";

export default function ProfilePage() {
  const { balance, toast } = useApp();
  const { bets, error } = useBets();
  const p = usePoll<{ nick: string; avatar: string | null }>("/api/profile", 0);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error || (p.error && !p.data)) return <ErrorBox>{error ?? p.error}</ErrorBox>;
  if (!bets || !p.data) return <Skeleton rows={6} />;
  const save = async (nick: string, avatar: string | null) => {
    setBusy(true);
    const r = await postJson("/api/profile", { nick, avatar });
    setBusy(false);
    if (!r.ok) return toast(/avatar/.test(r.data.error ?? "") ? "Uruchom plik baza.sql w Supabase, żeby zapisać awatar" : r.data.error ?? "Nie udało się", "err");
    toast("Profil zapisany", "ok");
    setEdit(false);
    p.reload();
    window.dispatchEvent(new Event("profil"));
  };
  return (
    <>
      {edit ? <AvatarPicker nick={p.data.nick} avatar={p.data.avatar} busy={busy} onSave={save} /> : null}
      <ProfileView nick={p.data.nick} avatar={p.data.avatar} balance={balance} bets={bets} action={<button className="btn-ghost" onClick={() => setEdit(!edit)}><Pencil size={15} /> {edit ? "Zamknij" : "Zmień awatar i nick"}</button>} />
    </>
  );
}
