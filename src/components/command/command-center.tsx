import { useCallback, useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Columns3, Grid2x2, Maximize, Minimize, PanelsLeftRight, Pencil, Settings, Square } from "lucide-react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { activeShift, applyView, applyPanePatch, defaultConfig, LAYOUT_LABELS, LAYOUT_SLOTS, movePane, newId, parseConfig, slotName, STORAGE_KEY, type DashboardConfig, type LayoutId, type PaneConfig } from "@/lib/dashboard-config";
import { getDesktop } from "@/lib/desktop-bridge";
import { DragLayer, type DragStart } from "./drag-layer";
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

// Desktop app only: true while a menu, pop-up or the Settings window is open. Site views are
// drawn on top of the page, so they must step aside or they would cover the menu.
function useOverlayOpen(enabled: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const check = () => setOpen(Boolean(document.querySelector('[role="dialog"],[role="alertdialog"],[data-radix-popper-content-wrapper]')));
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true });
    check();
    return () => observer.disconnect();
  }, [enabled]);
  return open;
}

const ICON = "h-5 w-5 shrink-0";
const LAYOUTS: { id: LayoutId; hint: string; icon: ReactNode }[] = [
  { id: "command", hint: "One large panel on the left, two stacked on the right", icon: <PanelsLeftRight className={ICON} /> },
  { id: "quad", hint: "Four panels in a grid", icon: <Grid2x2 className={ICON} /> },
  { id: "columns", hint: "Three panels side by side", icon: <Columns3 className={ICON} /> },
  { id: "focus", hint: "One panel at a time, with tabs to switch", icon: <Square className={ICON} /> },
];

// The clock ticks every second. It lives in its own small component so that tick redraws
// only these few characters, not every panel on the wall (keeps CPU use low on 24/7 screens).
// Shift is calculated from Settings, not supplied by CAD or the staffing application.
function HeaderClock({ shift }: { shift: DashboardConfig["shift"] }) {
  const now = useClock();
  const hhmmss = (d: Date | null, utc = false) => !d ? "--:--:--" : [utc ? d.getUTCHours() : d.getHours(), utc ? d.getUTCMinutes() : d.getMinutes(), utc ? d.getUTCSeconds() : d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <div className="flex shrink-0 items-center gap-4 font-mono">
      <span className="text-3xl font-bold tabular-nums leading-none tracking-wider">{hhmmss(now)}</span>
      <span className="hidden flex-col leading-tight sm:flex">
        <span className="text-xs text-muted-foreground">ZULU</span>
        <span className="text-sm tabular-nums">{hhmmss(now, true)}Z</span>
      </span>
      <span className="rounded-sm border border-primary/50 bg-primary/15 px-2.5 py-1 text-sm font-bold uppercase tracking-wider text-primary">{now ? activeShift(now, shift) : "—"}-Shift</span>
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

// One labeled button in the top bar. Buttons sit in a row with faint divider lines between them.
const barBtn = "flex h-12 items-center gap-2 px-3.5 text-sm font-medium transition-colors";
const barIdle = "text-muted-foreground hover:bg-accent hover:text-foreground";

export function CommandCenter() {
  const [config, setConfig] = useDashboardConfig();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [kiosk, setKiosk] = useState(false);
  const [barShown, setBarShown] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [drag, setDrag] = useState<DragStart | null>(null);
  const desktop = getDesktop();
  const overlayOpen = useOverlayOpen(Boolean(desktop));

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setKiosk(false); };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Desktop app: tuck the site views away while something needs to appear in front of them.
  const viewsHidden = overlayOpen || drag !== null;
  useEffect(() => { desktop?.hideAll(viewsHidden); }, [desktop, viewsHidden]);

  // Desktop app: close site views for panels that are no longer on screen (frees memory).
  const layout = config?.layout;
  const shownIds = !config ? "" : config.panes
    .filter((p, i) => p.source.kind === "url" && (config.layout === "focus" || i < LAYOUT_SLOTS[config.layout]))
    .map((p) => p.id).join(",");
  useEffect(() => { if (layout) desktop?.keep(shownIds ? shownIds.split(",") : []); }, [desktop, layout, shownIds]);

  if (!config) return <div className="flex h-screen items-center justify-center bg-background text-base text-muted-foreground">Getting things ready…</div>;

  const toggleKiosk = async () => {
    if (!kiosk) {
      setKiosk(true); setBarShown(false);
      try { await document.documentElement.requestFullscreen(); } catch { /* not allowed in frame */ }
      toast("Full screen is on", { description: "Move the mouse to the very top of the screen to bring this bar back." });
    } else { setKiosk(false); if (document.fullscreenElement) await document.exitFullscreen(); }
  };

  // Change one panel by its stable ID; swapping below changes position, not its content.
  const updatePane = (id: string, patch: Partial<PaneConfig>) => setConfig((c) => ({ ...c, panes: c.panes.map((p) => (p.id === id ? applyPanePatch(p, patch) : p)) }));
  const swap = (a: string, b: string) => setConfig((c) => {
    const panes = [...c.panes];
    const i = panes.findIndex((p) => p.id === a), j = panes.findIndex((p) => p.id === b);
    const pa = panes[i], pb = panes[j];
    if (!pa || !pb) return c;
    panes[i] = pb; panes[j] = pa;
    return { ...c, panes };
  });
  // Divider sizes are stored per grid group. Renaming group IDs loses those saved sizes.
  const saveSizes = (groupId: string) => (sizes: Record<string, number>) => setConfig((c) => ({ ...c, sizes: { ...c.sizes, [groupId]: sizes } }));

  const slots = Math.min(LAYOUT_SLOTS[config.layout], config.panes.length);
  const canDrag = config.layout !== "focus" && slots > 1;
  const startDrag = (index: number) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    setDrag({ index, x: event.clientX, y: event.clientY });
  };
  const endDrag = (to: number | null) => {
    const from = drag?.index;
    setDrag(null);
    if (from === undefined || to === null || to === from) return;
    const name = config.panes[from]?.title ?? "Panel";
    setConfig((c) => movePane(c, from, to));
    toast.success(`${name} moved to ${(slotName(config.layout, to) ?? "its new place").toLowerCase()}`);
  };

  const renderPane = (index: number, visible = true) => {
    const pane = config.panes[index];
    if (!pane) return <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Empty space. Open Settings and press “Add a panel” to fill it.</div>;
    return (
      <div data-pane-slot={index} className="h-full">
        <Pane
          key={pane.id}
          pane={pane}
          presets={config.presets}
          visible={visible}
          swapTargets={config.panes.filter((p) => p.id !== pane.id).map((p) => ({ id: p.id, title: p.title }))}
          onChange={(patch) => updatePane(pane.id, patch)}
          onSwap={(other) => swap(pane.id, other)}
          onSavePreset={(name, url) => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name, url, zoom: 100, refreshSec: 0 }] }))}
          {...(canDrag ? { onDragStart: startDrag(index) } : {})}
        />
      </div>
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
            <button key={p.id} onClick={() => setConfig((c) => ({ ...c, focusIndex: i }))} className={cn("flex shrink-0 items-center gap-2 rounded-sm border px-3 py-1.5 text-sm font-medium", i === fi ? "border-primary bg-primary/15 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
              <span className="font-mono text-xs opacity-60">{i + 1}</span>{p.title}
            </button>
          ))}
        </div>
        {/* Keep all panes mounted so feeds keep running; show only the chosen one */}
        <div className="relative min-h-0 flex-1">
          {config.panes.map((p, i) => <div key={p.id} className={cn("absolute inset-0", i !== fi && "invisible")}>{renderPane(i, i === fi)}</div>)}
        </div>
      </div>
    );
  }

  const barHidden = kiosk && !barShown;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <Toaster theme="dark" position="top-center" offset={8} />
      {/* Full screen: the bar is tucked away; touching the top edge of the screen brings it back. */}
      {barHidden && <div className="fixed inset-x-0 top-0 z-40 h-2" onMouseEnter={() => setBarShown(true)} />}
      <header onMouseLeave={() => { if (kiosk) setBarShown(false); }} className={cn("z-30 flex min-h-16 shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-card px-4 py-2", barHidden && "hidden")}>
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-destructive font-mono text-sm font-bold text-destructive-foreground">FD</div>
          {editingTitle ? (
            <input autoFocus aria-label="Dashboard name" value={config.deptTitle} onChange={(e) => setConfig((c) => ({ ...c, deptTitle: e.target.value }))} onBlur={() => setEditingTitle(false)} onKeyDown={(e) => e.key === "Enter" && setEditingTitle(false)} className="h-10 min-w-0 flex-1 rounded-sm border border-input bg-background px-2 text-lg font-semibold outline-hidden" />
          ) : (
            <button onClick={() => setEditingTitle(true)} title="Click to change this name" className="min-w-0 truncate text-lg font-semibold tracking-wide hover:text-primary">{config.deptTitle}</button>
          )}
        </div>

        <HeaderClock shift={config.shift} />

        <nav aria-label="Dashboard controls" className="flex flex-1 basis-auto justify-end">
          <div className="flex flex-wrap items-center divide-x divide-border/80 overflow-hidden rounded-md border border-border/80">
            <span className="hidden h-12 items-center px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground xl:flex">View</span>
            {LAYOUTS.map((l) => (
              <button key={l.id} title={l.hint} aria-pressed={config.layout === l.id} onClick={() => setConfig((c) => ({ ...c, layout: l.id }))} className={cn(barBtn, config.layout === l.id ? "bg-primary text-primary-foreground" : barIdle)}>{l.icon}{LAYOUT_LABELS[l.id]}</button>
            ))}
            <AlertDialog>
              <AlertDialogTrigger className={cn(barBtn, barIdle)} title="Save a named setup of panels and sites"><Pencil className={ICON} />Custom view</AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Customize your panels</AlertDialogTitle><AlertDialogDescription className="text-base">You are creating a view for a specific task. Choose the panels, their sites and the arrangement, then give your view a name and save it. You can switch whole views from the top bar or share one through Settings. Your current setup stays unchanged until you save.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Not now</AlertDialogCancel><AlertDialogAction onClick={() => { setCustomize(true); setSettingsOpen(true); }}>Customize panels</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {config.views.length > 0 && <label className="flex items-center gap-2 px-3 text-sm text-muted-foreground">Saved view<select aria-label="Saved view" className="h-9 max-w-40 rounded-sm border border-border bg-background px-2 text-foreground" value="" onChange={(e) => { const view = config.views.find((v) => v.id === e.target.value); if (view) { setConfig((c) => applyView(c, view)); toast.success(`Now showing “${view.name}”`); } }}><option value="">Choose a view…</option>{config.views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
            <button title={kiosk ? "Leave full screen" : "Fill the whole screen and tuck this bar away"} onClick={() => void toggleKiosk()} className={cn(barBtn, barIdle)}>{kiosk ? <Minimize className={ICON} /> : <Maximize className={ICON} />}{kiosk ? "Exit full screen" : "Full screen"}</button>
            <button title="Add or arrange panels, manage saved sites, and more" onClick={() => { setCustomize(false); setSettingsOpen(true); }} className={cn(barBtn, barIdle)}><Settings className={ICON} />Settings</button>
          </div>
        </nav>
      </header>

      <main className="min-h-0 flex-1 p-1.5" key={config.layout}>
        <div className={cn("h-full transition-opacity duration-150", drag && "opacity-0")}>{grid}</div>
      </main>
      {drag && <DragLayer start={drag} titles={config.panes.slice(0, slots).map((p) => p.title)} onDone={endDrag} />}

      <SettingsDialog customize={customize} open={settingsOpen} onOpenChange={setSettingsOpen} config={config} setConfig={setConfig} />
    </div>
  );
}
