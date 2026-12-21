import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DemoModule } from "@/lib/dashboard-config";
import { cn } from "@/lib/utils";

// All content in this file is invented simulation data, not a connection to agency systems.
// Timer values are milliseconds (1000 = one second); cleanup stops timers when panels unmount.
function useTick(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)] as T;

// Edit these lists to customize sample incident types, units, streets, and roster names.
const CALL_TYPES: { type: string; pri: 1 | 2 | 3; units: string[] }[] = [
  { type: "Structure Fire", pri: 1, units: ["E-1", "E-3", "L-2", "BC-1", "M-4"] },
  { type: "ALS Medical", pri: 2, units: ["M-4", "E-5"] },
  { type: "MVA w/ Entrapment", pri: 1, units: ["R-1", "E-2", "M-6", "M-7"] },
  { type: "BLS Medical", pri: 3, units: ["M-8"] },
  { type: "Cardiac Arrest", pri: 1, units: ["M-2", "E-4", "EMS-1"] },
  { type: "Fire Alarm – Commercial", pri: 3, units: ["E-6", "L-1"] },
  { type: "Brush Fire", pri: 2, units: ["BR-3", "E-7"] },
  { type: "Gas Leak – Residential", pri: 2, units: ["E-2", "HM-1"] },
  { type: "Fall / Lift Assist", pri: 3, units: ["M-5"] },
  { type: "Water Rescue", pri: 1, units: ["R-1", "BT-2", "M-3"] },
];
const STREETS = ["N Main St", "Oak Ridge Dr", "Industrial Pkwy", "E 14th Ave", "Harbor Blvd", "Willow Ct", "Station Rd", "Lakeview Ter", "Commerce Way", "Pine Hollow Ln"];
const STATUSES = ["Dispatched", "En Route", "On Scene", "Working"] as const;

interface Incident { id: string; type: string; pri: 1 | 2 | 3; address: string; units: string[]; start: number; status: (typeof STATUSES)[number] }

let incSeq = 4120;
function makeIncident(ageSec: number): Incident {
  const c = pick(CALL_TYPES);
  incSeq += 1;
  return {
    id: `26-${String(incSeq).padStart(6, "0")}`,
    type: c.type,
    pri: c.pri,
    address: `${100 + Math.floor(Math.random() * 9800)} ${pick(STREETS)}`,
    units: c.units,
    start: Date.now() - ageSec * 1000,
    status: ageSec > 600 ? "Working" : ageSec > 240 ? "On Scene" : ageSec > 60 ? "En Route" : "Dispatched",
  };
}

const fmtElapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h > 0 ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

function CadFeed() {
  const [incidents, setIncidents] = useState<Incident[]>(() => [2400, 1310, 820, 400, 95, 20].map(makeIncident));
  const now = useTick(1000);
  useEffect(() => {
    const t = setInterval(() => {
      setIncidents((list) => {
        const aged = list.map((i) => {
          const a = (Date.now() - i.start) / 1000;
          const status: Incident["status"] = a > 600 ? "Working" : a > 240 ? "On Scene" : a > 60 ? "En Route" : "Dispatched";
          return { ...i, status };
        });
        const next = [makeIncident(0), ...aged];
        return next.length > 9 ? next.slice(0, 9) : next;
      });
    }, 22000);
    return () => clearInterval(t);
  }, []);
  const p1 = incidents.filter((i) => i.pri === 1).length;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-4 border-b border-border bg-muted/40 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>Active: <b className="text-foreground">{incidents.length}</b></span>
        <span>Priority 1: <b className="text-status-alert">{p1}</b></span>
        <span className="ml-auto flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-status-ok" />Live feed · simulated</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="sticky top-0 bg-card font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-3 py-1.5">Incident #</th><th className="px-2">Call Type</th><th className="px-2">Address</th><th className="px-2">Units</th><th className="px-2">Status</th><th className="px-3 text-right">Elapsed</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((i) => {
              const el = now - i.start;
              return (
                <tr key={i.id} className="border-b border-border/60 transition-colors hover:bg-accent/40">
                  <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">{i.id}</td>
                  <td className="px-2">
                    <span className="flex items-center gap-2 font-medium">
                      <span className={cn("h-full w-1 self-stretch rounded-sm", i.pri === 1 ? "bg-status-alert" : i.pri === 2 ? "bg-status-warn" : "bg-status-idle")} style={{ minHeight: 14 }} />
                      {i.type}
                    </span>
                  </td>
                  <td className="px-2 text-muted-foreground">{i.address}</td>
                  <td className="px-2">
                    <div className="flex flex-wrap gap-1">
                      {i.units.map((u) => <span key={u} className="rounded-sm border border-border bg-secondary px-1 font-mono text-[10px]">{u}</span>)}
                    </div>
                  </td>
                  <td className="px-2 font-mono text-[11px] uppercase">
                    <span className={cn(i.status === "Dispatched" ? "text-status-warn" : i.status === "En Route" ? "text-primary" : "text-status-ok")}>{i.status}</span>
                  </td>
                  <td className={cn("px-3 text-right font-mono tabular-nums", el > 1800_000 ? "text-status-alert" : "text-foreground")}>{fmtElapsed(el)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type AppStatus = "In Service" | "En Route" | "On Scene" | "Out of Service";
interface Station { name: string; captain: string; crew: number; required: number; apparatus: { id: string; status: AppStatus }[] }
const BASE_STATIONS: Station[] = [
  { name: "Station 1", captain: "Capt. R. Alvarez", crew: 7, required: 7, apparatus: [{ id: "E-1", status: "In Service" }, { id: "L-1", status: "In Service" }, { id: "BC-1", status: "In Service" }] },
  { name: "Station 2", captain: "Capt. D. Okafor", crew: 6, required: 6, apparatus: [{ id: "E-2", status: "In Service" }, { id: "M-2", status: "In Service" }, { id: "R-1", status: "In Service" }] },
  { name: "Station 3", captain: "Lt. S. Brennan", crew: 4, required: 5, apparatus: [{ id: "E-3", status: "In Service" }, { id: "M-3", status: "Out of Service" }] },
  { name: "Station 4", captain: "Capt. M. Chen", crew: 5, required: 5, apparatus: [{ id: "E-4", status: "In Service" }, { id: "M-4", status: "In Service" }] },
  { name: "Station 5", captain: "Lt. J. Whitaker", crew: 6, required: 6, apparatus: [{ id: "E-5", status: "In Service" }, { id: "L-2", status: "In Service" }, { id: "M-5", status: "In Service" }] },
  { name: "Station 6", captain: "Capt. A. Ruiz", crew: 4, required: 4, apparatus: [{ id: "E-6", status: "In Service" }, { id: "BR-3", status: "In Service" }] },
];
const STATUS_CYCLE: AppStatus[] = ["In Service", "In Service", "En Route", "On Scene", "In Service", "Out of Service"];

function RosterBoard() {
  const [stations, setStations] = useState<Station[]>(BASE_STATIONS);
  useEffect(() => {
    const t = setInterval(() => {
      setStations((list) => list.map((s) => ({
        ...s,
        crew: Math.random() < 0.08 ? Math.max(s.required - 1, Math.min(s.required + 1, s.crew + (Math.random() < 0.5 ? -1 : 1))) : s.crew,
        apparatus: s.apparatus.map((a) => (Math.random() < 0.18 ? { ...a, status: pick(STATUS_CYCLE) } : a)),
      })));
    }, 6000);
    return () => clearInterval(t);
  }, []);
  const onDuty = stations.reduce((n, s) => n + s.crew, 0);
  const required = stations.reduce((n, s) => n + s.required, 0);
  const compliant = stations.every((s) => s.crew >= s.required);
  const all = stations.flatMap((s) => s.apparatus);
  const count = (st: AppStatus) => all.filter((a) => a.status === st).length;
  const dot = (st: AppStatus) => st === "In Service" ? "bg-status-ok" : st === "Out of Service" ? "bg-status-alert" : st === "En Route" ? "bg-status-warn" : "bg-primary";
  return (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-4 gap-px border-b border-border bg-border">
        {[["On Duty", `${onDuty}/${required}`], ["In Service", count("In Service")], ["Committed", count("En Route") + count("On Scene")], ["OOS", count("Out of Service")]].map(([k, v]) => (
          <div key={k} className="bg-card px-3 py-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{k}</div>
            <div className="font-mono text-lg font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <div className={cn("flex items-center justify-between px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider", compliant ? "bg-status-ok/15 text-status-ok" : "bg-status-alert/15 text-status-alert")}>
        <span>Minimum Staffing: {compliant ? "Compliant" : "Below Minimum"}</span>
        <span className="text-muted-foreground">Simulated roster</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
          {stations.map((s) => {
            const short = s.crew < s.required;
            return (
              <div key={s.name} className={cn("rounded-md border bg-muted/40 p-2", short ? "border-status-alert/60" : "border-border")}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold">{s.name}</span>
                  <span className={cn("font-mono text-xs tabular-nums", short ? "text-status-alert" : "text-status-ok")}>{s.crew}/{s.required}</span>
                </div>
                <div className="text-xs text-muted-foreground">{s.captain}</div>
                <div className="mt-2 space-y-1">
                  {s.apparatus.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-sm bg-card px-1.5 py-0.5 text-xs">
                      <span className="font-mono font-semibold">{a.id}</span>
                      <span className="flex items-center gap-1.5 text-muted-foreground"><span className={cn("h-1.5 w-1.5 rounded-full", dot(a.status))} />{a.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Analytics() {
  const [hourly, setHourly] = useState(() =>
    Array.from({ length: 24 }, (_, h) => ({ h: `${String(h).padStart(2, "0")}`, calls: Math.round(6 + 10 * Math.sin(((h - 6) / 24) * Math.PI * 2 - 0.5) ** 2 + Math.random() * 6) })),
  );
  const [resp, setResp] = useState(() => Array.from({ length: 12 }, (_, i) => ({ t: `${i * 2}h`, fire: 5.2 + Math.random() * 1.5, ems: 6.4 + Math.random() * 1.8 })));
  const [util, setUtil] = useState(() => ["M-2", "M-3", "M-4", "M-5", "M-6", "E-1", "E-2", "E-4"].map((u) => ({ u, pct: Math.round(15 + Math.random() * 55) })));
  useEffect(() => {
    const t = setInterval(() => {
      setHourly((d) => d.map((x, i) => (i === d.length - 1 ? { ...x, calls: x.calls + (Math.random() < 0.4 ? 1 : 0) } : x)));
      setResp((d) => [...d.slice(1), { t: "now", fire: 5 + Math.random() * 1.6, ems: 6.2 + Math.random() * 2 }].map((x, i) => ({ ...x, t: `${i * 2}h` })));
      setUtil((d) => d.map((x) => ({ ...x, pct: Math.max(5, Math.min(95, x.pct + Math.round((Math.random() - 0.5) * 8))) })));
    }, 8000);
    return () => clearInterval(t);
  }, []);
  const total = useMemo(() => hourly.reduce((n, x) => n + x.calls, 0), [hourly]);
  const last = resp[resp.length - 1];
  const kpis = [
    ["24h Call Volume", String(total), "text-foreground"],
    ["Avg Fire Response", `${last ? last.fire.toFixed(1) : "–"} min`, "text-primary"],
    ["Avg EMS Response", `${last ? last.ems.toFixed(1) : "–"} min`, "text-status-ok"],
    ["90th % Turnout", "1:18", "text-foreground"],
  ];
  const axis = { stroke: "var(--muted-foreground)", fontSize: 10, tickLine: false, axisLine: false } as const;
  const tip = { contentStyle: { background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 } };
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_1fr_1fr] gap-2 overflow-auto p-2">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {kpis.map(([k, v, c]) => (
          <div key={k} className="rounded-md border border-border bg-muted/40 px-3 py-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{k}</div>
            <div className={cn("font-mono text-xl font-semibold tabular-nums", c)}>{v}</div>
          </div>
        ))}
      </div>
      <div className="min-h-[140px] rounded-md border border-border bg-muted/40 p-2">
        <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Call volume · last 24 hours</div>
        <ResponsiveContainer width="100%" height="88%">
          <BarChart data={hourly}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="h" {...axis} /><YAxis {...axis} width={24} /><Tooltip {...tip} cursor={{ fill: "var(--accent)" }} /><Bar dataKey="calls" fill="var(--chart-1)" radius={[2, 2, 0, 0]} isAnimationActive={false} /></BarChart>
        </ResponsiveContainer>
      </div>
      <div className="grid min-h-[140px] grid-cols-2 gap-2">
        <div className="rounded-md border border-border bg-muted/40 p-2">
          <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Avg response (min)</div>
          <ResponsiveContainer width="100%" height="85%">
            <LineChart data={resp}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="t" {...axis} /><YAxis {...axis} width={24} domain={[4, 9]} /><Tooltip {...tip} /><Line dataKey="fire" stroke="var(--chart-1)" dot={false} strokeWidth={2} isAnimationActive={false} /><Line dataKey="ems" stroke="var(--chart-2)" dot={false} strokeWidth={2} isAnimationActive={false} /></LineChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-col rounded-md border border-border bg-muted/40 p-2">
          <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Unit utilization (UHU %)</div>
          <div className="flex min-h-0 flex-1 flex-col justify-around gap-1">
            {util.map((x) => (
              <div key={x.u} className="flex items-center gap-2 text-xs">
                <span className="w-9 font-mono">{x.u}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-sm bg-secondary">
                  <div className={cn("h-full transition-all duration-700", x.pct > 70 ? "bg-status-alert" : x.pct > 45 ? "bg-status-warn" : "bg-status-ok")} style={{ width: `${x.pct}%` }} />
                </div>
                <span className="w-8 text-right font-mono tabular-nums text-muted-foreground">{x.pct}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DemoModuleView({ module }: { module: DemoModule }) {
  if (module === "cad") return <CadFeed />;
  if (module === "roster") return <RosterBoard />;
  return <Analytics />;
}
