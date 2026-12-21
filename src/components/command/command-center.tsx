import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Columns3, Grid2x2, Maximize, Minimize, PanelsLeftRight, Pencil, Plus, Settings, Square, Zap } from "lucide-react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { activeShift, defaultConfig, demoPanes, LAYOUT_SLOTS, makePane, newId, parseConfig, STORAGE_KEY, type DashboardConfig, type LayoutId, type PaneConfig } from "@/lib/dashboard-config";
import { Pane } from "./pane";
import { SettingsDialog } from "./settings-dialog";

// Device-local settings: load after the page mounts, then save every change below.
// If settings disappear, check STORAGE_KEY and storage errors before changing defaults.
function useDashboardConfig() {
  const [config, setConfigState] = useState<DashboardConfig | null>(null);
  useEffect(() => {
    let loaded: DashboardConfig | null = null;
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) loaded = parseConfig(JSON.parse(raw)); } catch { loaded = null; }
    setConfigState(loaded ?? defaultConfig());
  }, []);
  const setConfig = useCallback((fn: (c: DashboardConfig) => DashboardConfig) => {
    setConfigState((c) => {
      if (!c) return c;
      const next = fn(c);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage full */ }
      return next;
    });
  }, []);
  return [config, setConfig] as const;
}

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return now;
}

const LAYOUTS: { id: LayoutId; label: string; icon: ReactNode }[] = [
  { id: "command", label: "3-Pane Command Split", icon: <PanelsLeftRight className="h-4 w-4" /> },
  { id: "quad", label: "2x2 Quad Grid", icon: <Grid2x2 className="h-4 w-4" /> },
  { id: "columns", label: "3-Column Split", icon: <Columns3 className="h-4 w-4" /> },
  { id: "focus", label: "Focus Mode", icon: <Square className="h-4 w-4" /> },
];

// The clock ticks every second. It lives in its own small component so that tick redraws
// only these few characters, not every panel on the wall (keeps CPU use low on 24/7 screens).
// Shift is calculated from Settings, not supplied by CAD or the staffing application.
function HeaderClock({ shift }: { shift: DashboardConfig["shift"] }) {
  const now = useClock();
  const hhmmss = (d: Date | null, utc = false) => !d ? "--:--:--" : [utc ? d.getUTCHours() : d.getHours(), utc ? d.getUTCMinutes() : d.getMinutes(), utc ? d.getUTCSeconds() : d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <div className="flex items-center gap-4 font-mono">
      <span className="text-2xl font-bold tabular-nums leading-none tracking-wider">{hhmmss(now)}</span>
      <span className="hidden flex-col leading-tight sm:flex">
        <span className="text-[10px] text-muted-foreground">ZULU</span>
        <span className="text-xs tabular-nums">{hhmmss(now, true)}Z</span>
      </span>
      <span className="rounded-sm border border-primary/50 bg-primary/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-primary">{now ? activeShift(now, shift) : "—"}-Shift</span>
    </div>
  );
}

function Handle({ vertical }: { vertical?: boolean }) {
  return (
    <Separator className={cn("group relative flex items-center justify-center", vertical ? "h-1.5" : "w-1.5")}>
      <div className={cn("rounded-full bg-border transition-colors group-hover:bg-primary group-data-[separator=active]:bg-primary", vertical ? "h-0.5 w-10" : "h-10 w-0.5")} />
    </Separator>
  );
}

export function CommandCenter() {
  const [config, setConfig] = useDashboardConfig();
  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [kiosk, setKiosk] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setKiosk(false); };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  if (!config) return <div className="flex h-screen items-center justify-center bg-background font-mono text-xs uppercase tracking-widest text-muted-foreground">Initializing command center…</div>;

  const toggleKiosk = async () => {
    if (!kiosk) { setKiosk(true); try { await document.documentElement.requestFullscreen(); } catch { /* not allowed in frame */ } }
    else { setKiosk(false); if (document.fullscreenElement) await document.exitFullscreen(); }
  };

  // Change one panel by its stable ID; swapping below changes position, not its content.
  const updatePane = (id: string, patch: Partial<PaneConfig>) => setConfig((c) => ({ ...c, panes: c.panes.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const swap = (a: string, b: string) => setConfig((c) => {
    const panes = [...c.panes];
    const i = panes.findIndex((p) => p.id === a), j = panes.findIndex((p) => p.id === b);
    const pa = panes[i], pb = panes[j];
    if (!pa || !pb) return c;
    panes[i] = pb; panes[j] = pa;
    return { ...c, panes };
  });
  // Divider sizes are stored per grid group. Renaming group IDs loses those saved sizes.
  const saveSizes = (groupId: string) => (layout: Record<string, number>) => setConfig((c) => ({ ...c, sizes: { ...c.sizes, [groupId]: layout } }));

  const slots = Math.min(LAYOUT_SLOTS[config.layout], config.panes.length);
  const renderPane = (index: number) => {
    const pane = config.panes[index];
    if (!pane) return <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">Empty slot</div>;
    return (
      <Pane
        key={pane.id}
        pane={pane}
        presets={config.presets}
        editMode={editMode}
        swapTargets={config.panes.filter((p) => p.id !== pane.id).map((p) => ({ id: p.id, title: p.title }))}
        onChange={(patch) => updatePane(pane.id, patch)}
        onSwap={(other) => swap(pane.id, other)}
        onSavePreset={(name, url) => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name, url, zoom: 100, refreshSec: 0, cropPx: 48 }] }))}
        {...(config.panes.length > 1 ? { onRemove: () => setConfig((c) => ({ ...c, panes: c.panes.filter((p) => p.id !== pane.id), focusIndex: 0 })) } : {})}
      />
    );
  };
  const grp = (id: string, orientation: "horizontal" | "vertical", children: ReactNode) => (
    <Group id={id} orientation={orientation} className="h-full w-full" onLayoutChanged={saveSizes(id)} {...(config.sizes[id] ? { defaultLayout: config.sizes[id] } : {})}>{children}</Group>
  );

  // Change defaultSize/minSize here to adjust the grids; saved divider sizes take priority.
  let grid: ReactNode;
  if (config.layout === "command") {
    grid = grp("command-h", "horizontal", <>
      <Panel id="p0" defaultSize="50%" minSize="20%">{renderPane(0)}</Panel>
      <Handle />
      <Panel id="right" defaultSize="50%" minSize="20%">
        {grp("command-v", "vertical", <>
          <Panel id="p1" defaultSize="50%" minSize="15%">{renderPane(1)}</Panel>
          <Handle vertical />
          <Panel id="p2" defaultSize="50%" minSize="15%">{renderPane(2)}</Panel>
        </>)}
      </Panel>
    </>);
  } else if (config.layout === "quad") {
    grid = grp("quad-v", "vertical", <>
      <Panel id="top" defaultSize="50%" minSize="15%">{grp("quad-top", "horizontal", <><Panel id="p0" defaultSize="50%" minSize="15%">{renderPane(0)}</Panel><Handle /><Panel id="p1" defaultSize="50%" minSize="15%">{renderPane(1)}</Panel></>)}</Panel>
      <Handle vertical />
      <Panel id="bottom" defaultSize="50%" minSize="15%">{grp("quad-bottom", "horizontal", <><Panel id="p2" defaultSize="50%" minSize="15%">{renderPane(2)}</Panel><Handle /><Panel id="p3" defaultSize="50%" minSize="15%">{renderPane(3)}</Panel></>)}</Panel>
    </>);
  } else if (config.layout === "columns") {
    grid = grp("cols", "horizontal", <>
      <Panel id="p0" defaultSize="33.33%" minSize="15%">{renderPane(0)}</Panel><Handle />
      <Panel id="p1" defaultSize="33.33%" minSize="15%">{renderPane(1)}</Panel><Handle />
      <Panel id="p2" defaultSize="33.34%" minSize="15%">{renderPane(2)}</Panel>
    </>);
  } else {
    const fi = Math.min(config.focusIndex, config.panes.length - 1);
    grid = (
      <div className="flex h-full flex-col gap-1.5">
        <div className="flex shrink-0 gap-1 overflow-x-auto">
          {config.panes.map((p, i) => (
            <button key={p.id} onClick={() => setConfig((c) => ({ ...c, focusIndex: i }))} className={cn("flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider", i === fi ? "border-primary bg-primary/15 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
              <span className="text-[10px] opacity-60">{i + 1}</span>{p.title}
            </button>
          ))}
        </div>
        {/* Keep all panes mounted so feeds keep running; show only the focused one */}
        <div className="relative min-h-0 flex-1">
          {config.panes.map((p, i) => <div key={p.id} className={cn("absolute inset-0", i !== fi && "invisible")}>{renderPane(i)}</div>)}
        </div>
      </div>
    );
  }

  const hidden = config.panes.length - slots;

  return (
    <div className="group/app flex h-screen flex-col overflow-hidden bg-background">
      <Toaster theme="dark" position="bottom-right" />
      {kiosk && <div className="peer fixed inset-x-0 top-0 z-40 h-2" />}
      <header className={cn("z-50 grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border bg-card px-3", kiosk && "fixed inset-x-0 top-0 -translate-y-full shadow-lg transition-transform duration-200 hover:translate-y-0 peer-hover:translate-y-0")}>
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-destructive font-mono text-[11px] font-bold text-destructive-foreground">FD</div>
          {editingTitle ? (
            <input autoFocus value={config.deptTitle} onChange={(e) => setConfig((c) => ({ ...c, deptTitle: e.target.value }))} onBlur={() => setEditingTitle(false)} onKeyDown={(e) => e.key === "Enter" && setEditingTitle(false)} className="h-7 min-w-0 rounded-sm border border-input bg-background px-2 text-sm font-semibold outline-hidden" />
          ) : (
            <button onClick={() => setEditingTitle(true)} title="Click to rename" className="min-w-0 truncate text-sm font-semibold tracking-wide hover:text-primary">{config.deptTitle}</button>
          )}
          <span className="hidden shrink-0 items-center gap-1.5 rounded-sm border border-status-ok/40 bg-status-ok/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-status-ok md:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-status-ok" />Systems Nominal
          </span>
        </div>

        <HeaderClock shift={config.shift} />

        <div className="flex items-center justify-end gap-1">
          <div className="flex rounded-sm border border-border p-0.5">
            {LAYOUTS.map((l) => (
              <button key={l.id} title={l.label} onClick={() => setConfig((c) => ({ ...c, layout: l.id }))} className={cn("flex h-7 w-8 items-center justify-center rounded-sm", config.layout === l.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>{l.icon}</button>
            ))}
          </div>
          <Button size="sm" variant={editMode ? "default" : "ghost"} className="h-8 gap-1.5 px-2 text-xs" onClick={() => setEditMode((e) => !e)}><Pencil className="h-3.5 w-3.5" /><span className="hidden lg:inline">{editMode ? "Done" : "Edit Layout"}</span></Button>
          {editMode && <Button size="sm" variant="secondary" className="h-8 gap-1 px-2 text-xs" onClick={() => setConfig((c) => ({ ...c, panes: [...c.panes, makePane({ title: `Panel ${c.panes.length + 1}` })] }))}><Plus className="h-3.5 w-3.5" />Panel</Button>}
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title="Load Fire/EMS demo presets" onClick={() => setConfig((c) => ({ ...c, layout: "command", panes: demoPanes(), sizes: {} }))}><Zap className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title={kiosk ? "Exit kiosk" : "Kiosk fullscreen"} onClick={() => void toggleKiosk()}>{kiosk ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</Button>
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title="Settings / URL Manager" onClick={() => setSettingsOpen(true)}><Settings className="h-4 w-4" /></Button>
        </div>
      </header>

      {editMode && (
        <div className="flex shrink-0 items-center gap-3 border-b border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary">
          <Pencil className="h-3 w-3" />Edit mode: rename panels, use “Swap position…” to move them around, drag the dividers to resize. To change what a panel shows, use its Source button.
          {hidden > 0 && <span className="text-muted-foreground">{hidden} panel(s) not shown in this layout — swap their position or use Focus Mode.</span>}
        </div>
      )}

      <main className="min-h-0 flex-1 p-1.5" key={config.layout}>{grid}</main>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} config={config} setConfig={setConfig} />
    </div>
  );
}
