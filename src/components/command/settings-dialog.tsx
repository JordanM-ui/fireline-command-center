import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Download, PackageMinus, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { defaultConfig, importView, LAYOUT_LABELS, newId, parseConfig, restoreExampleSites, THEMES, type AppPreset, type CustomView, type DashboardConfig, type ThemeId } from "@/lib/dashboard-config";
import { getDesktop, type UninstallInfo } from "@/lib/desktop-bridge";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  config: DashboardConfig;
  setConfig: (fn: (c: DashboardConfig) => DashboardConfig) => void;
  /** Opens a saved view on the dashboard in Custom view mode so it can be changed there. */
  onEditView: (view: CustomView) => void;
  /** Replacing the dashboard clears pending moves instead of saving them into another view. */
  onUseView: (view: CustomView) => void;
  onReplaceConfig: (config: DashboardConfig) => void;
}

const lbl = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const field = "h-9 rounded-md border border-input bg-background px-2 text-sm";

/** A small sample of a theme, drawn in that theme's own colors (data-theme scopes the colors). */
function ThemeSample({ theme }: { theme: ThemeId }) {
  return (
    <div data-theme={theme} aria-hidden className="space-y-1.5 rounded-sm border border-border bg-background p-2 text-foreground">
      <div className="flex items-center gap-1.5 rounded-sm border border-border bg-card px-1.5 py-1 text-[11px]">
        <span className="font-semibold">Dispatch Calls</span>
        <span className="ml-auto rounded-sm bg-primary px-1.5 font-semibold text-primary-foreground">A-Shift</span>
      </div>
      <div className="flex items-end gap-1 rounded-sm border border-border bg-card p-1.5">
        {(["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"] as const).map((bar, i) => <span key={bar} className={cn("w-3 rounded-sm", bar)} style={{ height: 10 + i * 6 }} />)}
        <span className="ml-auto space-y-0.5 text-right text-[11px] leading-tight">
          <span className="block text-status-ok">In service</span>
          <span className="block text-status-warn">En route</span>
          <span className="block text-status-alert">Priority 1</span>
          <span className="block text-muted-foreground">Sample text</span>
        </span>
      </div>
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

// Settings has three tabs: colors and shift schedule, custom views and saved sites, backup and reset.
// Panels themselves are arranged on the dashboard (Custom view mode), not here.
export function SettingsDialog({ open, onOpenChange, config, setConfig, onEditView, onUseView, onReplaceConfig }: Props) {
  const [backupPreview, setBackupPreview] = useState<DashboardConfig | null>(null);
  const [uninstallInfo, setUninstallInfo] = useState<UninstallInfo | null>(null);
  const [uninstallBusy, setUninstallBusy] = useState(false);
  const viewFileRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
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
  // Sharing is a local file download. No passwords, cookies or last-visited session links are included.
  const download = (data: unknown, filename: string) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  };
  const loadView = async (file: File) => {
    try {
      const next = importView(config, JSON.parse(await file.text()));
      if (!next) throw new Error("Invalid view");
      setConfig(() => next); toast.success("View added to Custom views. Choose Use view to show it.");
    } catch { toast.error("That file isn't a valid Command Center view. Your setup was not changed."); }
  };
  // Saved sites and panels are separate copies: editing a saved site does not change a panel
  // that already shows it. Pick it again with Change site to apply the new address and settings.
  const updatePreset = (id: string, patch: Partial<AppPreset>) =>
    setConfig((c) => ({ ...c, presets: c.presets.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  // The backup file holds the layout and web addresses, not website passwords or sign-ins.
  // Treat it as private if addresses are internal or contain access codes.
  const exportJson = () => download(config, `command-center-full-backup-${new Date().toISOString().slice(0, 10)}.json`);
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
          <DialogTitle className="text-xl">Settings</DialogTitle>
          <DialogDescription className="text-sm">Choose your colors, manage saved sites and custom views, and back up your setup. Everything stays on this computer unless you export a file.</DialogDescription>
        </DialogHeader>

        <AlertDialog open={backupPreview !== null} onOpenChange={(o) => { if (!o) setBackupPreview(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Replace your whole setup?</AlertDialogTitle><AlertDialogDescription className="text-base">This full backup will replace your current panels, saved sites, all custom views and settings. Website sign-ins are not included. Save a full backup of your current setup first if you want to keep it.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep my current setup</AlertDialogCancel><AlertDialogAction onClick={() => { if (backupPreview) { onReplaceConfig(backupPreview); toast.success("Your full backup has been restored"); } setBackupPreview(null); }}>Restore full backup</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Tabs defaultValue="themes">
          <TabsList className="mb-4"><TabsTrigger value="themes">Themes &amp; colors</TabsTrigger><TabsTrigger value="views">Custom views</TabsTrigger><TabsTrigger value="backup">Backup &amp; reset</TabsTrigger></TabsList>
          <TabsContent value="themes" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section className="space-y-3" aria-label="Color theme">
          <div><h3 className="text-base font-semibold">Color theme</h3><p className="text-sm text-muted-foreground">Pick the colors for the whole dashboard. It changes right away. Websites shown inside panels keep their own colors.</p></div>
          <div className="grid gap-3 sm:grid-cols-3">
            {THEMES.map((t) => (
              <button key={t.id} type="button" aria-pressed={config.theme === t.id} onClick={() => setConfig((c) => ({ ...c, theme: t.id }))} className={cn("space-y-2 rounded-md border-2 p-2.5 text-left transition-colors", config.theme === t.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/60")}>
                <ThemeSample theme={t.id} />
                <span className="flex items-center gap-1.5 text-base font-semibold">{t.name}{config.theme === t.id && <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-primary"><Check className="h-4 w-4" />In use</span>}</span>
                <span className="block text-xs text-muted-foreground">{t.hint}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="space-y-3 rounded-md border border-border p-3" aria-label="Shift schedule">
          <div><h3 className="text-base font-semibold">Shift schedule</h3><p className="text-sm text-muted-foreground">Decides which shift name shows beside the clock.</p></div>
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
            <p className="text-sm text-muted-foreground">A view is a named set of panels and their sites. Press Custom view in the top bar to make one right on the dashboard. Edit view opens that view on the dashboard so you can change it. Export copies only that ONE view to a file; importing adds a view here without replacing your other views or settings.</p>
            <p className="text-xs text-muted-foreground">View files contain web addresses, not sign-ins. Check addresses for private access codes before sharing. Each person signs in with their own account.</p>
            {config.views.length === 0 && <p className="rounded-md border border-dashed border-border p-5 text-muted-foreground">No custom views yet. Close Settings and choose Custom view in the top bar to save your first one.</p>}
            {config.views.map((view) => <div key={view.id} data-testid="custom-view-row" className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
              <div className="min-w-0 flex-1"><h4 className="truncate font-semibold">{view.name}</h4><p className="text-xs text-muted-foreground">{LAYOUT_LABELS[view.layout]} · {view.panes.length} panels</p></div>
              <Button size="sm" onClick={() => { onUseView(view); onOpenChange(false); toast.success(`Now showing “${view.name}”`); }}>Use view</Button>
              <Button size="sm" variant="secondary" onClick={() => onEditView(view)}>Edit view</Button>
              <Button size="sm" variant="secondary" onClick={() => download({ format: "command-center-view-v1", view }, `command-center-view-${view.name.replace(/[^a-z0-9_-]/gi, "-")}.json`)}><Download className="mr-1.5 h-4 w-4" />Export this view</Button>
              <Confirm trigger={<Button size="sm" variant="ghost" className="text-destructive">Delete view</Button>} title={`Delete “${view.name}”?`} text="This removes the saved view from your list. Your current dashboard, saved sites and other views will stay as they are." action="Delete view" onConfirm={() => setConfig((c) => ({ ...c, views: c.views.filter((v) => v.id !== view.id) }))} />
            </div>)}
        <section className="space-y-2 border-t border-border pt-6" aria-label="Saved sites">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">Saved sites</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => { const next = restoreExampleSites(config); const count = next.presets.length - config.presets.length; setConfig(() => next); toast(count ? `${count} example ${count === 1 ? "site added" : "sites added"}. Replace YOUR-AGENCY with your own address.` : "The example sites are already in your list. Look for ImageTrend, Tyler and UKG below."); }}>Add example sites</Button>
              <Button size="sm" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name: "New site", url: "https://", zoom: 100, refreshSec: 0 }] }))}><Plus className="mr-1 h-4 w-4" />Add a site</Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">This is your list of favorite sites. To put one on screen, close Settings and press <b>Change site</b> on a panel. Changing a site here does not change a panel that already shows it — pick it again with Change site.</p>
          <div className="grid grid-cols-[1.2fr_2fr_70px_110px_36px] gap-1.5 text-xs text-muted-foreground">
            <span>Name</span><span>Web address</span><span>Size %</span><span>Auto-reload</span><span />
          </div>
          {config.presets.map((p) => (
            <div key={p.id} className="grid grid-cols-[1.2fr_2fr_70px_110px_36px] items-center gap-1.5">
              <Input aria-label="Site name" className="h-9 text-sm" value={p.name} onChange={(e) => updatePreset(p.id, { name: e.target.value })} />
              <Input aria-label={`Web address of ${p.name}`} className="h-9 font-mono text-sm" value={p.url} onChange={(e) => updatePreset(p.id, { url: e.target.value })} />
              <Input aria-label={`Size of ${p.name} in percent`} className="h-9 text-sm" type="number" min={75} max={125} value={p.zoom} onChange={(e) => updatePreset(p.id, { zoom: Math.max(75, Math.min(125, Number(e.target.value) || 100)) })} />
              <select aria-label={`Reload ${p.name} automatically`} className={cn(field, "px-1")} value={p.refreshSec} onChange={(e) => updatePreset(p.id, { refreshSec: Number(e.target.value) })}>
                <option value={0}>Off</option><option value={30}>30 sec</option><option value={60}>1 minute</option><option value={300}>5 minutes</option>
              </select>
              <Button size="icon" variant="ghost" className="h-9 w-9" title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`} onClick={() => setConfig((c) => ({ ...c, presets: c.presets.filter((x) => x.id !== p.id) }))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </section>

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
              text="This restores the starting demo screen. All current panels, saved site addresses, custom views, divider sizes, color theme, dashboard name and shift settings on this computer will be reset to the original setup. It does not delete data on your websites or clear their sign-ins. Save a full backup first if you want to restore your setup later. This cannot be undone without a backup."
              action="Yes, reset data"
              onConfirm={() => { onReplaceConfig(defaultConfig()); toast.success("Reset complete. The starting demo screen is back."); onOpenChange(false); }}
            />
          </div>
          <p className="text-xs text-muted-foreground">A full backup copies ALL settings: your current panels, saved sites, every custom view, divider sizes, color theme, dashboard name and shift schedule. Restoring it replaces your entire setup. To share just ONE specific view instead, use Export this view in the Custom views tab. Neither file contains passwords or sign-in cookies. Web addresses may contain private access codes; review them before sharing.</p>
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
