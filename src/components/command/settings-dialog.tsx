import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Lightbulb, PackageMinus, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addPane, applyPanePatch, assignPreset, applyView, captureView, defaultConfig, DEMO_LABELS, importView, isValidUrl, LAYOUT_LABELS, LAYOUT_SLOTS, newId, normalizeUrl, parseConfig, parseView, slotName, restoreExampleSites, type AppPreset, type DashboardConfig, type DemoModule, type PaneConfig, type CustomView } from "@/lib/dashboard-config";

import { getDesktop, type UninstallInfo } from "@/lib/desktop-bridge";

interface Props {
  open: boolean;
  customize: boolean;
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

// Editing a custom view uses a draft: nothing replaces the dashboard until the user saves it.
export function SettingsDialog({ open, onOpenChange, customize, config: savedConfig, setConfig: saveConfig }: Props) {
  const [draft, setDraft] = useState<DashboardConfig | null>(null);
  const [viewName, setViewName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [backupPreview, setBackupPreview] = useState<DashboardConfig | null>(null);
  const [tab, setTab] = useState("panels");
  const [uninstallInfo, setUninstallInfo] = useState<UninstallInfo | null>(null);
  const [uninstallBusy, setUninstallBusy] = useState(false);
  // Ask the desktop shell about the running copy; browser previews cannot uninstall software.
  useEffect(() => {
    if (!open) return;
    let active = true;
    const desktop = getDesktop();
    setUninstallInfo(null);
    if (desktop?.uninstallInfo) void desktop.uninstallInfo().then((info) => { if (active) setUninstallInfo(info); }).catch(() => {});
    return () => { active = false; };
  }, [open]);
  const uninstall = async () => {
    const desktop = getDesktop();
    if (!desktop?.uninstall || uninstallBusy) return;
    setUninstallBusy(true);
    try {
      const result = await desktop.uninstall();
      if (result.status === "error" || result.status === "unavailable") toast.error(result.message);
    } catch { toast.error("Could not open the uninstall wizard. Use Windows Settings → Apps to uninstall Command Center."); }
    finally { setUninstallBusy(false); }
  };
  const viewFileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && customize) { setDraft(structuredClone(savedConfig)); setViewName(""); setEditId(null); setTab("panels"); }
    if (!open) { setDraft(null); setEditId(null); }
    // Start the draft once on opening, not whenever the saved dashboard changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customize]);
  const config = draft ?? savedConfig;
  const setConfig = (fn: (c: DashboardConfig) => DashboardConfig) => {
    if (draft) setDraft((c) => c ? fn(c) : c); else saveConfig(fn);
  };
  const saveView = () => {
    if (!viewName.trim()) { toast.error("Give this view a name first"); return; }
    const view = captureView(config, viewName, editId ?? newId());
    if (!parseView(view)) { toast.error("Check that every panel has a complete web address before saving."); return; }
    saveConfig((c) => ({ ...applyView(c, view), views: editId ? c.views.map((v) => v.id === editId ? view : v) : [...c.views, view] }));
    toast.success(`“${view.name}” saved. Choose it from Saved view in the top bar.`);
    onOpenChange(false);
  };
  const editView = (view: CustomView) => {
    setDraft(applyView(savedConfig, view)); setViewName(view.name); setEditId(view.id); setTab("panels");
  };
  // Sharing is a local file download. No passwords, cookies or last-visited session links are included.
  const download = (data: unknown, filename: string) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  };
  const loadView = async (file: File) => {
    try {
      const next = importView(savedConfig, JSON.parse(await file.text()));
      if (!next) throw new Error("Invalid view");
      saveConfig(() => next); toast.success("View added to Custom views. Choose Use view to show it.");
    } catch { toast.error("That file isn't a valid Command Center view. Your setup was not changed."); }
  };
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
    if (!draft) onOpenChange(false);
    toast.success(`${p.name} is now showing in ${where}${draft ? " in this draft. Press Save view to keep it." : ""}`);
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
    download(savedConfig, `command-center-full-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  // Loading a backup replaces the entire setup, rather than merging sites or panels.
  const importJson = async (f: File) => {
    try {
      const parsed = parseConfig(JSON.parse(await f.text()));
      if (!parsed) throw new Error("bad");
      setBackupPreview(parsed);
    } catch {
      toast.error("That file isn't a Command Center backup");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="text-xl">{draft ? "Customize your panels" : "Settings"}</DialogTitle>
          <DialogDescription className="text-sm">Save sites and named views for different tasks. Everything stays on this computer unless you export a file.</DialogDescription>
        </DialogHeader>

        {draft && <div className="space-y-3 rounded-md border border-primary/40 bg-primary/10 p-3">
          <p>You are customizing a view. Choose your panels, sites and arrangement below. Save it with a name to switch back to this whole setup later. Closing without saving discards these changes.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="View name" placeholder="Name your view, e.g. Morning briefing" value={viewName} onChange={(e) => setViewName(e.target.value)} className="min-w-48 flex-1" maxLength={100} />
            <select aria-label="Arrangement for this view" className={field} value={config.layout} onChange={(e) => setConfig((c) => ({ ...c, layout: e.target.value as DashboardConfig["layout"] }))}>{Object.entries(LAYOUT_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            <Button onClick={saveView}>Save view</Button>
          </div>
          <p className="text-xs text-muted-foreground">Views keep panel positions, divider sizes, content size, reload choices and starting web addresses — not passwords or sign-ins. Drag the dashboard dividers before opening Custom view to include those sizes.</p>
        </div>}
        <AlertDialog open={backupPreview !== null} onOpenChange={(o) => { if (!o) setBackupPreview(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Replace your whole setup?</AlertDialogTitle><AlertDialogDescription className="text-base">This full backup will replace your current panels, saved sites, all custom views and settings. Website sign-ins are not included. Save a full backup of your current setup first if you want to keep it.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep my current setup</AlertDialogCancel><AlertDialogAction onClick={() => { if (backupPreview) { saveConfig(() => backupPreview); toast.success("Your full backup has been restored"); } setBackupPreview(null); }}>Restore full backup</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Tabs value={tab} onValueChange={setTab}>
          {!draft && <TabsList className="mb-4"><TabsTrigger value="panels">Panels &amp; sites</TabsTrigger><TabsTrigger value="views">Custom views</TabsTrigger><TabsTrigger value="backup">Backup &amp; reset</TabsTrigger></TabsList>}
          <TabsContent value="panels" className="space-y-4">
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
                  <Button size="icon" variant="ghost" className="h-9 w-9" title={`Empty panel ${i + 1}`} aria-label={`Empty panel ${i + 1}`} onClick={() => updatePane(pane.id, { source: { kind: "empty" } })}><Trash2 className="h-4 w-4" /></Button>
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
              <Button size="sm" variant="secondary" onClick={() => { const next = restoreExampleSites(config); const count = next.presets.length - config.presets.length; setConfig(() => next); toast(count ? `${count} example ${count === 1 ? "site added" : "sites added"}. Replace YOUR-AGENCY with your own address.` : "The example sites are already in your list. Look for ImageTrend, Tyler and UKG below."); }}>Add example sites</Button>
              <Button size="sm" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name: "New site", url: "https://", zoom: 100, refreshSec: 0 }] }))}><Plus className="mr-1 h-4 w-4" />Add a site</Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">This is your list of favorite sites. Saving a site here does not put it on screen by itself — use “Show in a panel…” on its row.</p>
          <div className="grid grid-cols-[1.2fr_2fr_70px_110px_150px_36px] gap-1.5 text-xs text-muted-foreground">
            <span>Name</span><span>Web address</span><span>Size %</span><span>Auto-reload</span><span>Put on screen</span><span />
          </div>
          {config.presets.map((p) => (
            <div key={p.id} className="grid grid-cols-[1.2fr_2fr_70px_110px_150px_36px] items-center gap-1.5">
              <Input aria-label="Site name" className="h-9 text-sm" value={p.name} onChange={(e) => updatePreset(p.id, { name: e.target.value })} />
              <Input aria-label={`Web address of ${p.name}`} className="h-9 font-mono text-sm" value={p.url} onChange={(e) => updatePreset(p.id, { url: e.target.value })} />
              <Input aria-label={`Size of ${p.name} in percent`} className="h-9 text-sm" type="number" min={75} max={125} value={p.zoom} onChange={(e) => updatePreset(p.id, { zoom: Math.max(75, Math.min(125, Number(e.target.value) || 100)) })} />
              <select aria-label={`Reload ${p.name} automatically`} className={cn(field, "px-1")} value={p.refreshSec} onChange={(e) => updatePreset(p.id, { refreshSec: Number(e.target.value) })}>
                <option value={0}>Off</option><option value={30}>30 sec</option><option value={60}>1 minute</option><option value={300}>5 minutes</option>
              </select>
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

          </TabsContent>
          <TabsContent value="views" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold">Your custom views</h3>
              <Button variant="secondary" onClick={() => viewFileRef.current?.click()}><Upload className="mr-1.5 h-4 w-4" />Import a view</Button>
              <input ref={viewFileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Import view file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadView(f); e.target.value = ""; }} />
            </div>
            <p className="text-sm text-muted-foreground">A view is a named set of panels and their sites. Use Custom view in the top bar to create one. Export copies only that specific view; importing adds it here without replacing your other views or settings.</p>
            <p className="text-xs text-muted-foreground">View files contain web addresses, not sign-ins. Check addresses for private access codes before sharing. Each person signs in with their own account.</p>
            {savedConfig.views.length === 0 && <p className="rounded-md border border-dashed border-border p-5 text-muted-foreground">No custom views yet. Close Settings and choose Custom view in the top bar to save your first one.</p>}
            {savedConfig.views.map((view) => <div key={view.id} data-testid="custom-view-row" className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
              <div className="min-w-0 flex-1"><h4 className="truncate font-semibold">{view.name}</h4><p className="text-xs text-muted-foreground">{LAYOUT_LABELS[view.layout]} · {view.panes.length} panels</p></div>
              <Button size="sm" onClick={() => { saveConfig((c) => applyView(c, view)); onOpenChange(false); toast.success(`Now showing “${view.name}”`); }}>Use view</Button>
              <Button size="sm" variant="secondary" onClick={() => editView(view)}>Edit view</Button>
              <Button size="sm" variant="secondary" onClick={() => download({ format: "command-center-view-v1", view }, `command-center-view-${view.name.replace(/[^a-z0-9_-]/gi, "-")}.json`)}><Download className="mr-1.5 h-4 w-4" />Export this view</Button>
              <Confirm trigger={<Button size="sm" variant="ghost" className="text-destructive">Delete view</Button>} title={`Delete “${view.name}”?`} text="This removes the saved view from your list. Your current dashboard, saved sites and other views will stay as they are." action="Delete view" onConfirm={() => saveConfig((c) => ({ ...c, views: c.views.filter((v) => v.id !== view.id) }))} />
            </div>)}
          </TabsContent>
          <TabsContent value="backup">
        <section className="space-y-2 border-t border-border pt-4" aria-label="Backup and reset">
          <span className={lbl}>Backup and reset</span>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={exportJson}><Download className="mr-1.5 h-4 w-4" />Save full backup</Button>
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="mr-1.5 h-4 w-4" />Restore full backup</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
            <Confirm
              trigger={<Button size="sm" variant="destructive" className="ml-auto"><RotateCcw className="mr-1.5 h-4 w-4" />Reset data</Button>}
              title="Start over?"
              text="This restores the starting demo screen. All current panels, saved site addresses, custom views, divider sizes, dashboard name and shift settings on this computer will be reset to the original setup. It does not delete data on your websites or clear their sign-ins. Save a full backup first if you want to restore your setup later. This cannot be undone without a backup."
              action="Yes, reset data"
              onConfirm={() => { saveConfig(() => defaultConfig()); setFresh(""); toast.success("Reset complete. The starting demo screen is back."); onOpenChange(false); }}
            />
          </div>
          <p className="text-xs text-muted-foreground">A full backup copies ALL settings: your current panels, saved sites, every custom view, divider sizes, dashboard name and shift schedule. Restoring it replaces your entire setup. To share just ONE specific view instead, use Export this view in the Custom views tab. Neither file contains passwords or sign-in cookies. Web addresses may contain private access codes; review them before sharing.</p>
        </section>
        <section className="mt-6 space-y-3 border-t border-border pt-4" aria-label="Uninstall app">
          <h3 className={lbl}>Uninstall app</h3>
          <p className="text-sm text-muted-foreground">Remove the installed copy of Command Center you are currently using. This is different from Reset data: your saved settings, views and website sign-ins are kept.</p>
          <Button size="sm" variant="destructive" disabled={!uninstallInfo?.available || uninstallBusy} onClick={() => void uninstall()}><PackageMinus className="mr-1.5 h-4 w-4" />{uninstallBusy ? "Opening uninstall wizard…" : "Uninstall Command Center"}</Button>
          <p className="text-xs text-muted-foreground">{uninstallInfo?.available ? `Version ${uninstallInfo.version}. You will be asked to confirm before the Windows uninstall wizard opens and this app closes.` : uninstallInfo?.reason ?? "Available in the Windows app installed with the setup wizard, not in a browser preview."}</p>
        </section>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
