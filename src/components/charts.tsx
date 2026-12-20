"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMoney, fmtMoney0 } from "@/lib/format";

const GRID = "#24282e";
const AXIS = { fill: "#8a919b", fontSize: 11 };
const tip = {
  contentStyle: { background: "#1a1d21", border: "1px solid #24282e", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "#8a919b" },
  itemStyle: { color: "#e9ebee" },
};

export function BalanceChart({ data, height = 240 }: { data: { t: number; saldo: number }[]; height?: number }) {
  if (data.length < 2) return <ChartEmpty height={height} text="Wykres salda pojawi się po pierwszych operacjach." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="g-saldo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3ecf8e" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#3ecf8e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tick={AXIS} tickLine={false} axisLine={false}
          tickFormatter={(t) => new Date(t).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })} minTickGap={40} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => fmtMoney0(v)} domain={["auto", "auto"]} />
        <Tooltip {...tip} labelFormatter={(t) => new Date(Number(t)).toLocaleString("pl-PL")} formatter={(v) => [fmtMoney(Number(v)), "Saldo"]} />
        <Area type="monotone" dataKey="saldo" stroke="#3ecf8e" strokeWidth={2} fill="url(#g-saldo)" isAnimationActive={false} />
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
        <Bar dataKey="zysk" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.day} fill={d.zysk >= 0 ? "#3ecf8e" : "#f2555a"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function OutcomeDonut({ won, lost, voided, pending }: { won: number; lost: number; voided: number; pending: number }) {
  const data = [
    { name: "Wygrane", value: won, color: "#3ecf8e" },
    { name: "Przegrane", value: lost, color: "#f2555a" },
    { name: "Zwroty", value: voided, color: "#f0b429" },
    { name: "Oczekujące", value: pending, color: "#4a515b" },
  ].filter((d) => d.value > 0);
  if (!data.length) return <ChartEmpty height={180} text="Brak kuponów." />;
  return (
    <div className="flex items-center gap-4">
      <div className="h-[160px] w-[160px] flex-none">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={48} outerRadius={72} stroke="none" isAnimationActive={false}>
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
            <span className={`num font-semibold ${r.profit >= 0 ? "text-win" : "text-loss"}`}>{r.profit >= 0 ? "+" : ""}{fmtMoney(r.profit)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-panel2">
            <div className={`h-full rounded-full ${r.profit >= 0 ? "bg-win" : "bg-loss"}`} style={{ width: `${(Math.abs(r.profit) / max) * 100}%` }} />
          </div>
          <div className="mt-0.5 text-[11px] text-mute">{r.count} kuponów · {r.won} W / {r.lost} P</div>
        </li>
      ))}
    </ul>
  );
}

function ChartEmpty({ height, text }: { height: number; text: string }) {
  return <div className="grid place-items-center text-sm text-mute" style={{ height }}>{text}</div>;
}
