import "server-only";
import { ImageResponse } from "next/og";
import { FONTS } from "./share-fonts";
import { TAGLINE } from "./brand";
import { MARK_PNG, MARK_H, WORD_PNG, WORD_H } from "./brand-image";
import { normBet } from "./norm";
import type { BetRow } from "./db-types";

/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */

const C = { bg: "#0b0e11", panel: "#151a1f", panel2: "#1c2229", line: "#2a323c", ink: "#edf1f5", mute: "#8b96a3", win: "#76e11f", loss: "#ff5c62", warn: "#f5b83d" };
const money = (v: number) => v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Herb pobierany tylko z serwera ESPN; przy problemie obrazek powstaje bez niego. */
async function crest(url: string | null): Promise<string | null> {
  if (!url || !/^https:\/\/a\.espncdn\.com\//.test(url)) return null;
  try {
    const small = url.replace(/^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/.+\.png)$/, "https://a.espncdn.com/combiner/i?img=$1&w=120&h=120");
    let res = await fetch(small, { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    if (!res.ok && small !== url) res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpeg)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 600_000 ? null : `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

const HEAD: Record<string, { text: string; color: string }> = {
  won: { text: "Wygrany", color: C.win }, lost: { text: "Przegrany", color: C.loss }, void: { text: "Zwrot", color: C.warn },
  cashed: { text: "Wykupiony", color: C.warn }, pending: { text: "W grze", color: C.ink }, cancelled: { text: "Anulowany", color: C.mute },
};

export async function betImage(raw: BetRow, nick: string) {
  const bet = normBet(raw);
  const shown = bet.bet_selections.slice(0, 8);
  const more = bet.bet_selections.length - shown.length;
  const logos = new Map<string, string | null>();
  await Promise.all([...new Set(shown.flatMap((s) => [s.home_logo, s.away_logo]).filter((x): x is string => !!x))].map(async (u) => logos.set(u, await crest(u))));
  const h = HEAD[bet.status] ?? HEAD.pending;
  const paid = bet.status === "won" || bet.status === "cashed" || bet.status === "void";
  const profit = bet.payout - bet.stake;
  const f = (k: keyof typeof FONTS) => Buffer.from(FONTS[k], "base64");
  const Crest = ({ url, name }: { url: string | null; name: string }) => {
    const src = url ? logos.get(url) : null;
    return src ? <img src={src} width={44} height={44} style={{ objectFit: "contain" }} /> :
      <div style={{ display: "flex", width: 44, height: 44, borderRadius: 22, background: C.panel2, color: C.mute, alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 800 }}>{name.slice(0, 1)}</div>;
  };
  const Num = ({ label, value, color, end }: { label: string; value: string; color?: string; end?: boolean }) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: end ? "flex-end" : "flex-start" }}>
      <div style={{ display: "flex", fontSize: 26, color: C.mute }}>{label}</div>
      <div style={{ display: "flex", fontSize: end ? 60 : 44, fontWeight: 800, color: color ?? C.ink, letterSpacing: -1 }}>{value}</div>
    </div>
  );
  const height = 436 + shown.length * 148 + (more > 0 ? 60 : 0);
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.bg, backgroundImage: "linear-gradient(160deg, #1d4a0c 0%, #0b0e11 42%)", padding: 48, color: C.ink, fontFamily: "Manrope, ManropeExt", fontWeight: 500 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 30 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <img src={MARK_PNG} width={92} height={Math.round(92 * MARK_H)} style={{ marginRight: 20 }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 800 }}>{nick}</div>
              <div style={{ display: "flex", fontSize: 24, color: C.mute }}>{`${bet.bet_selections.length === 1 ? "Kupon pojedynczy" : `Kupon AKO, typów: ${bet.bet_selections.length}`}, ${new Date(bet.placed_at).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw" })}`}</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: h.color }}>{h.text}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", background: C.panel, borderRadius: 28, border: `2px solid ${bet.status === "won" ? "#3f8a17" : C.line}`, overflow: "hidden", flexGrow: 1 }}>
          {shown.map((s, i) => (
            <div key={s.id} style={{ display: "flex", height: 148, padding: "0 32px", alignItems: "center", borderTop: i ? `2px solid ${C.line}` : "none" }}>
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, marginRight: 22, background: s.status === "won" ? C.win : s.status === "lost" ? C.loss : s.status === "void" ? C.warn : "#3a434e" }} />
              <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, width: 0 }}>
                <div style={{ display: "flex", fontSize: 32, fontWeight: 800 }}>{s.pick_label.slice(0, 40)}</div>
                <div style={{ display: "flex", fontSize: 23, color: C.mute, marginBottom: 8 }}>{`${s.market_label.slice(0, 46)}${s.result_note ? `. ${s.result_note.slice(0, 26)}` : ""}`}</div>
                <div style={{ display: "flex", alignItems: "center", fontSize: 24 }}>
                  <Crest url={s.home_logo} name={s.home} />
                  <div style={{ display: "flex", margin: "0 12px" }}>{`${s.home} – ${s.away}`.slice(0, 48)}</div>
                  <Crest url={s.away_logo} name={s.away} />
                </div>
              </div>
              <div style={{ display: "flex", fontSize: 38, fontWeight: 800, marginLeft: 20 }}>{(s.book_odds ?? s.odds).toFixed(2)}</div>
            </div>
          ))}
          {more > 0 ? <div style={{ display: "flex", height: 60, alignItems: "center", justifyContent: "center", color: C.mute, fontSize: 24, borderTop: `2px solid ${C.line}` }}>{`i jeszcze ${more}`}</div> : null}
          <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", alignItems: "flex-end", padding: "26px 32px 28px", background: C.panel2, borderTop: `3px dashed ${C.line}` }}>
            <Num label="Stawka" value={money(bet.stake)} />
            <Num label="Kurs" value={bet.total_odds.toFixed(2)} />
            {bet.status === "lost" ? <Num end label="Wynik" value={`−${money(bet.stake)}`} color={C.loss} /> :
              paid ? <Num end label={`Wypłata (${profit >= 0 ? "+" : "−"}${money(Math.abs(profit))})`} value={money(bet.payout)} color={bet.status === "won" ? C.win : C.warn} /> :
              <Num end label="Możliwa wygrana" value={money(bet.potential_return)} color={C.win} />}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 26, fontSize: 22, color: C.mute }}><img src={WORD_PNG} width={190} height={Math.round(190 * WORD_H)} /><div style={{ display: "flex" }}>{TAGLINE}</div></div>
      </div>
    ),
    {
      width: 1080, height,
      fonts: [
        { name: "Manrope", data: f("latin-500"), weight: 500 }, { name: "Manrope", data: f("latin-800"), weight: 800 },
        { name: "ManropeExt", data: f("latin-ext-500"), weight: 500 }, { name: "ManropeExt", data: f("latin-ext-800"), weight: 800 },
      ],
      headers: { "cache-control": "private, no-store" },
    },
  );
}
