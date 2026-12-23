import { useRef, useState, type ReactNode } from "react";
import { Download, Lightbulb, Plus, RotateCcw, Trash2, Upload, Zap } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addPane, applyPanePatch, assignPreset, defaultConfig, DEMO_LABELS, demoPanes, isValidUrl, LAYOUT_LABELS, LAYOUT_SLOTS, newId, normalizeUrl, parseConfig, slotName, TEMPLATE_PRESETS, type AppPreset, type DashboardConfig, type DemoModule, type PaneConfig } from "@/lib/dashboard-config";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  config: DashboardConfig;
  setConfig: (fn: (c: DashboardConfig) => DashboardConfig) => void;
}

const lbl = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const field = "h-9 rounded-md border border-input bg-background px-2 text-sm";

function showing(pane: PaneConfig): string {
  if (pane.source.kind === "demo") return `${DEMO_LABELS[pane.source.module]} (sample)`;
  if (pane.source.kind === "url") { try { return new URL(pane.source.url).hostname.replace(/^www\./, ""); } catch { return pane.source.url; } }
  return "Nothing yet";
}

/** A small picture of the screen with one numbered box per panel, so people can see where each one sits. */
function ScreenMap({ config, fresh }: { config: DashboardConfig; fresh: string }) {
  const count = Math.min(LAYOUT_SLOTS[config.layout], config.panes.length);
  const box = (i: number, extra = "") => {
    const pane = config.panes[i];
    return (
      <div key={i} className={cn("flex min-h-0 min-w-0 items-center justify-center gap-1.5 rounded-sm border px-1.5 text-xs", pane ? "border-border bg-card text-foreground" : "border-dashed border-border text-muted-foreground", pane?.id === fresh && "border-primary bg-primary/15 text-primary", extra)}>
        {pane ? <><span className="font-mono font-bold">{i + 1}</span><span className="truncate">{pane.title}</span></> : "empty"}
      </div>
    );
  };
  if (config.layout === "focus") {
    return <div className="flex h-24 w-full flex-wrap content-start gap-1 rounded-md border border-border bg-background p-1.5 sm:w-64">{config.panes.map((p, i) => <span key={p.id} className={cn("rounded-sm border px-1.5 py-0.5 font-mono text-xs", i === Math.min(config.focusIndex, config.panes.length - 1) ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground")}>{i + 1}</span>)}<span className="w-full pt-1 text-xs text-muted-foreground">One panel shows at a time. Use the numbered tabs to switch.</span></div>;
  }
  const grid = config.layout === "command" ? "grid-cols-2 grid-rows-2" : config.layout === "quad" ? "grid-cols-2 grid-rows-2" : "grid-cols-3 grid-rows-1";
  return (
    <div className={cn("grid h-24 w-full gap-1 rounded-md border border-border bg-background p-1.5 sm:w-64", grid)} aria-hidden>
      {Array.from({ length: Math.max(count, LAYOUT_SLOTS[config.layout]) }, (_, i) => box(i, config.layout === "command" && i === 0 ? "row-span-2" : ""))}
    </div>
  );
}

function Confirm({ trigger, title, text, action, onConfirm }: { trigger: ReactNode; title: string; text: string; action: string; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>No, keep things as they are</AlertDialogCancel>
          <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SettingsDialog({ open, onOpenChange, config, setConfig }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fresh, setFresh] = useState("");
  // Saved sites and panels are separate copies: editing a saved site does not change a panel
  // that already shows it. Show it in that panel again to apply the new address and settings.
  const updatePreset = (id: string, patch: Partial<AppPreset>) =>
    setConfig((c) => ({ ...c, presets: c.presets.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const updatePane = (id: string, patch: Partial<PaneConfig>) =>
    setConfig((c) => ({ ...c, panes: c.panes.map((p) => (p.id === id ? applyPanePatch(p, patch) : p)) }));
  const ready = (p: AppPreset) => {
    if (isValidUrl(normalizeUrl(p.url)) && !p.url.includes("YOUR-AGENCY")) return true;
    toast.error(`${p.name} still needs its real web address. Fill it in under “Saved sites” first.`);
    return false;
  };

  const sendToPanel = (p: AppPreset, target: string) => {
    if (!ready(p)) return;
    const where = target === "new" ? "a new panel" : `panel ${config.panes.findIndex((x) => x.id === target) + 1}`;
    setConfig((c) => assignPreset(c, p.id, target));
    onOpenChange(false);
    toast.success(`${p.name} is now showing in ${where}`);
  };

  // "Showing" list on a panel row: a saved site, an example screen, or nothing.
  const choose = (pane: PaneConfig, value: string) => {
    if (value === "empty") return updatePane(pane.id, { source: { kind: "empty" } });
    if (value.startsWith("demo:")) {
      const module = value.slice(5) as DemoModule;
      return updatePane(pane.id, { source: { kind: "demo", module }, title: DEMO_LABELS[module] });
    }
    const preset = config.presets.find((p) => p.id === value);
    if (preset && ready(preset)) setConfig((c) => assignPreset(c, preset.id, pane.id));
  };

  const addPanel = () => {
    const next = addPane(config);
    const added = next.panes[next.panes.length - 1];
    if (!added) return;
    setFresh(added.id);
    setConfig(() => next);
    const place = slotName(next.layout, next.panes.length - 1);
    const moved = next.layout !== config.layout ? ` The view changed to “${LAYOUT_LABELS[next.layout]}” so you can see it.` : "";
    toast.success(`Panel ${next.panes.length} added`, { description: `${next.layout === "focus" ? `It is tab ${next.panes.length}.` : `It is at the ${(place ?? "end").toLowerCase()} of the screen.`}${moved}` });
  };
  const swap = (a: number, b: number) => setConfig((c) => {
    const panes = [...c.panes];
    const pa = panes[a], pb = panes[b];
    if (!pa || !pb) return c;
    panes[a] = pb; panes[b] = pa;
    return { ...c, panes };
  });

  // The backup file holds the layout and web addresses, not website passwords or sign-ins.
  // Treat it as private if addresses are internal or contain access codes.
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `command-center-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  // Loading a backup replaces the entire setup, rather than merging sites or panels.
  const importJson = async (f: File) => {
    try {
      const parsed = parseConfig(JSON.parse(await f.text()));
      if (!parsed) throw new Error("bad");
      setConfig(() => parsed);
      toast.success("Your backup has been loaded");
    } catch {
      toast.error("That file isn't a Command Center backup");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Settings</DialogTitle>
          <DialogDescription className="text-sm">Arrange your panels, keep a list of the sites you use, and back everything up. Everything is saved on this computer only.</DialogDescription>
        </DialogHeader>

        <section className="space-y-3" aria-label="Your panels">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={lbl}>Your panels</span>
            <Button size="sm" onClick={addPanel}><Plus className="mr-1 h-4 w-4" />Add a panel</Button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ScreenMap config={config} fresh={fresh} />
            <div className="flex flex-1 gap-2.5 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
              <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="space-y-1">
                <p>Each panel is one box on your screen. The little picture shows where each numbered panel sits in the “{LAYOUT_LABELS[config.layout]}” view.</p>
                <p><b>To change what a panel shows,</b> press <b>Source</b> at the top of that panel and pick one of your saved sites — or pick it from the “Showing” list below.</p>
                <p><b>To move a panel,</b> hold the six dots at its top-left corner and drag it where you want it, or use “Swap with” below.</p>
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            {config.panes.map((pane, i) => {
              const place = i < LAYOUT_SLOTS[config.layout] ? slotName(config.layout, i) : null;
              return (
                <div key={pane.id} data-testid="panel-row" className={cn("grid grid-cols-[2rem_minmax(0,1fr)_2.25rem] items-center gap-2 rounded-md border border-border p-2 md:grid-cols-[2rem_7.5rem_minmax(0,1fr)_minmax(0,1.2fr)_9rem_2.25rem]", pane.id === fresh && "border-primary bg-primary/10")}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-secondary font-mono text-sm font-bold">{i + 1}</span>
                  <span className={cn("hidden text-xs md:block", place ? "text-status-ok" : "text-status-warn")}>{!place ? "Not on screen in this view" : config.layout === "focus" ? place : `On screen: ${place.toLowerCase()}`}{pane.id === fresh && <b className="ml-1 text-primary">· New</b>}</span>
                  <Input aria-label={`Name of panel ${i + 1}`} className="h-9 text-sm" value={pane.title} onChange={(e) => updatePane(pane.id, { title: e.target.value })} />
                  <select aria-label={`What panel ${i + 1} shows`} className={cn(field, "hidden md:block")} value="" onChange={(e) => e.target.value && choose(pane, e.target.value)}>
                    <option value="">Showing: {showing(pane)}</option>
                    {config.presets.length > 0 && <optgroup label="Your saved sites">{config.presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
                    <optgroup label="Example screens (sample data)">{(Object.keys(DEMO_LABELS) as DemoModule[]).map((m) => <option key={m} value={`demo:${m}`}>{DEMO_LABELS[m]}</option>)}</optgroup>
                    <option value="empty">Nothing (empty panel)</option>
                  </select>
                  <select aria-label={`Swap panel ${i + 1} with another panel`} className={cn(field, "hidden md:block")} value="" disabled={config.panes.length < 2} onChange={(e) => e.target.value && swap(i, Number(e.target.value))}>
                    <option value="">Swap with…</option>
                    {config.panes.map((other, j) => j !== i && <option key={other.id} value={j}>Panel {j + 1} — {other.title}</option>)}
                  </select>
                  <Button size="icon" variant="ghost" className="h-9 w-9" disabled={config.panes.length < 2} title={`Remove panel ${i + 1}`} aria-label={`Remove panel ${i + 1}`} onClick={() => setConfig((c) => ({ ...c, panes: c.panes.filter((x) => x.id !== pane.id), focusIndex: 0 }))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              );
            })}
          </div>
          {config.panes.length > LAYOUT_SLOTS[config.layout] && <p className="text-sm text-status-warn">The “{LAYOUT_LABELS[config.layout]}” view only has room for {LAYOUT_SLOTS[config.layout]} panels. To see the others, pick the “Single” view in the top bar, or swap them with a panel that is on screen.</p>}
        </section>

        <section className="space-y-2 border-t border-border pt-4" aria-label="Saved sites">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={lbl}>Saved sites</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, ...TEMPLATE_PRESETS.filter((t) => !c.presets.some((p) => p.id === t.id))] }))}>Add example sites</Button>
              <Button size="sm" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name: "New site", url: "https://", zoom: 100, refreshSec: 0, cropPx: 48 }] }))}><Plus className="mr-1 h-4 w-4" />Add a site</Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">This is your list of favorite sites. Saving a site here does not put it on screen by itself — use “Show in a panel…” on its row.</p>
          <div className="grid grid-cols-[1.2fr_2fr_70px_110px_80px_150px_36px] gap-1.5 text-xs text-muted-foreground">
            <span>Name</span><span>Web address</span><span>Size %</span><span>Auto-reload</span><span>Hide top (px)</span><span>Put on screen</span><span />
          </div>
          {config.presets.map((p) => (
            <div key={p.id} className="grid grid-cols-[1.2fr_2fr_70px_110px_80px_150px_36px] items-center gap-1.5">
              <Input aria-label="Site name" className="h-9 text-sm" value={p.name} onChange={(e) => updatePreset(p.id, { name: e.target.value })} />
              <Input aria-label={`Web address of ${p.name}`} className="h-9 font-mono text-sm" value={p.url} onChange={(e) => updatePreset(p.id, { url: e.target.value })} />
              <Input aria-label={`Size of ${p.name} in percent`} className="h-9 text-sm" type="number" min={75} max={125} value={p.zoom} onChange={(e) => updatePreset(p.id, { zoom: Math.max(75, Math.min(125, Number(e.target.value) || 100)) })} />
              <select aria-label={`Reload ${p.name} automatically`} className={cn(field, "px-1")} value={p.refreshSec} onChange={(e) => updatePreset(p.id, { refreshSec: Number(e.target.value) })}>
                <option value={0}>Off</option><option value={30}>30 sec</option><option value={60}>1 minute</option><option value={300}>5 minutes</option>
              </select>
              <Input aria-label={`How much of the top of ${p.name} to hide`} className="h-9 text-sm" type="number" min={0} max={160} value={p.cropPx} onChange={(e) => updatePreset(p.id, { cropPx: Number(e.target.value) || 0 })} />
              <select aria-label={`Show ${p.name} in a panel`} className="h-9 rounded-md border border-primary/50 bg-primary/10 px-1 text-sm font-semibold text-primary" value="" onChange={(e) => e.target.value && sendToPanel(p, e.target.value)}>
                <option value="">Show in a panel…</option>
                {config.panes.map((pane, i) => <option key={pane.id} value={pane.id}>Panel {i + 1} — {pane.title}</option>)}
                <option value="new">+ A new panel</option>
              </select>
              <Button size="icon" variant="ghost" className="h-9 w-9" title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`} onClick={() => setConfig((c) => ({ ...c, presets: c.presets.filter((x) => x.id !== p.id) }))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </section>

        <section className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3" aria-label="Shift schedule">
          <label className="space-y-1">
            <span className={lbl}>Shift names, in order</span>
            <Input className="h-9 text-sm" value={config.shift.names.join(",")} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, names: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } }))} />
            <span className="block text-xs text-muted-foreground">Put a comma between each name, like A,B,C</span>
          </label>
          <label className="space-y-1">
            <span className={lbl}>A day the first shift started</span>
            <Input className="h-9 text-sm" type="date" value={config.shift.anchorDate} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, anchorDate: e.target.value } }))} />
          </label>
          <label className="space-y-1">
            <span className={lbl}>Hour the shift changes</span>
            <Input className="h-9 text-sm" type="number" min={0} max={23} value={config.shift.startHour} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, startHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) } }))} />
            <span className="block text-xs text-muted-foreground">0 to 23. For example, 7 means 7:00 in the morning.</span>
          </label>
        </section>

        <section className="space-y-2 border-t border-border pt-4" aria-label="Backup and reset">
          <span className={lbl}>Backup and reset</span>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={exportJson}><Download className="mr-1.5 h-4 w-4" />Save a backup file</Button>
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="mr-1.5 h-4 w-4" />Load a backup file</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
            <Confirm
              trigger={<Button size="sm" variant="destructive" className="ml-auto"><Zap className="mr-1.5 h-4 w-4" />Load demo view</Button>}
              title="Load the demo view?"
              text="This replaces the panels on your screen with the built-in example screens (sample data only). Your list of saved sites is kept."
              action="Yes, load demo view"
              onConfirm={() => { setConfig((c) => ({ ...c, layout: "command", panes: demoPanes(), sizes: {} })); setFresh(""); onOpenChange(false); toast.success("Demo view loaded"); }}
            />
            <Confirm
              trigger={<Button size="sm" variant="ghost" className="text-destructive"><RotateCcw className="mr-1.5 h-4 w-4" />Start over</Button>}
              title="Start over from scratch?"
              text="This removes all your panels, saved sites and settings on this computer and puts everything back the way it was on day one. Save a backup file first if you might want them back."
              action="Yes, erase and start over"
              onConfirm={() => { setConfig(() => defaultConfig()); setFresh(""); toast.success("Everything is back to the starting setup"); }}
            />
          </div>
          <p className="text-xs text-muted-foreground">A backup file holds your panels and web addresses so you can copy them to another computer. It does not contain passwords.</p>
        </section>
      </DialogContent>
    </Dialog>
  );
}
