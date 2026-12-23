"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMoney, fmtMoney0, fmtSigned, plural } from "@/lib/format";

const GRID = "#1f252c";
const AXIS = { fill: "#8a919b", fontSize: 11 };
const tip = {
  contentStyle: { background: "rgba(21,26,31,.92)", border: "1px solid #76e11f33", borderRadius: 10, fontSize: 12, boxShadow: "0 12px 30px -10px rgba(0,0,0,.8)", backdropFilter: "blur(6px)" },
  labelStyle: { color: "#8b96a3" },
  itemStyle: { color: "#edf1f5", fontWeight: 700 },
};

export function BalanceChart({ data, height = 240, mini, label = "Saldo" }: { data: { t: number; saldo: number }[]; height?: number; mini?: boolean; label?: string }) {
  if (data.length < 2) return <ChartEmpty height={height} text={label === "Saldo" ? "Wykres salda pojawi się po pierwszych operacjach." : "Wykres pojawi się po dwóch rozliczonych kuponach."} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="g-saldo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#76e11f" stopOpacity={0.4} />
            <stop offset="100%" stopColor="#76e11f" stopOpacity={0} />
          </linearGradient>
          <filter id="g-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {mini ? null : <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="3 6" />}
        <XAxis hide={mini} dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tick={AXIS} tickLine={false} axisLine={false}
          tickFormatter={(t) => new Date(t).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })} minTickGap={40} />
        <YAxis hide={mini} tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => fmtMoney0(v)} domain={["auto", "auto"]} />
        <Tooltip {...tip} cursor={{ stroke: "#76e11f", strokeOpacity: 0.35, strokeDasharray: "4 4" }} labelFormatter={(t) => new Date(Number(t)).toLocaleString("pl-PL")} formatter={(v) => [fmtMoney(Number(v)), label]} />
        <Area type="monotone" dataKey="saldo" stroke="#76e11f" strokeWidth={2.5} fill="url(#g-saldo)" filter="url(#g-glow)" animationDuration={1100} animationEasing="ease-out"
          activeDot={{ r: 5, fill: "#76e11f", stroke: "#0e1114", strokeWidth: 3 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function ProfitBars({ data, height = 220 }: { data: { day: string; zysk: number }[]; height?: number }) {
  if (!data.length) return <ChartEmpty height={height} text="Brak rozliczonych kuponów w tym okresie." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(d) => d.slice(5).split("-").reverse().join(".")} minTickGap={20} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => fmtMoney0(v)} />
        <Tooltip {...tip} cursor={{ fill: "#ffffff08" }} formatter={(v) => [fmtMoney(Number(v)), "Zysk / strata"]} />
        <Bar dataKey="zysk" radius={[5, 5, 0, 0]} animationDuration={800} animationEasing="ease-out">
          {data.map((d) => <Cell key={d.day} fill={d.zysk >= 0 ? "#76e11f" : "#ff5c62"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function OutcomeDonut({ won, lost, voided, pending }: { won: number; lost: number; voided: number; pending: number }) {
  const data = [
    { name: "Wygrane", value: won, color: "#76e11f" },
    { name: "Przegrane", value: lost, color: "#ff5c62" },
    { name: "Zwroty", value: voided, color: "#f5b83d" },
    { name: "Oczekujące", value: pending, color: "#3a434e" },
  ].filter((d) => d.value > 0);
  if (!data.length) return <ChartEmpty height={180} text="Brak kuponów." />;
  return (
    <div className="flex items-center gap-4">
      <div className="h-[160px] w-[160px] flex-none">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={50} outerRadius={74} paddingAngle={3} cornerRadius={5} stroke="none" animationDuration={900}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip {...tip} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
            <span className="text-mute">{d.name}</span>
            <span className="num ml-auto pl-4 font-semibold">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Poziome paski zysku (np. wg ligi) – zwykły HTML, czytelny na telefonie. */
export function ProfitList({ rows }: { rows: { key: string; count: number; won: number; lost: number; profit: number }[] }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-mute">Brak rozliczonych kuponów.</p>;
  const max = Math.max(...rows.map((r) => Math.abs(r.profit)), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="truncate">{r.key}</span>
            <span className={`num font-semibold ${r.profit >= 0 ? "text-win" : "text-loss"}`}>{fmtSigned(r.profit)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-panel2">
            <div className={`h-full rounded-full ${r.profit >= 0 ? "bg-win" : "bg-loss"}`} style={{ width: `${(Math.abs(r.profit) / max) * 100}%` }} />
          </div>
          <div className="mt-0.5 text-[11px] text-mute">{r.count} {plural(r.count, "kupon", "kupony", "kuponów")}, {r.won} wygr. i {r.lost} przegr.</div>
        </li>
      ))}
    </ul>
  );
}

function ChartEmpty({ height, text }: { height: number; text: string }) {
  return <div className="grid place-items-center text-sm text-mute" style={{ height }}>{text}</div>;
}
