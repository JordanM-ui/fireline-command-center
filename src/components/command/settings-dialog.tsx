import { useRef } from "react";
import { Download, Plus, RotateCcw, Trash2, Upload, Zap } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assignPreset, defaultConfig, demoPanes, isValidUrl, newId, normalizeUrl, parseConfig, TEMPLATE_PRESETS, type AppPreset, type DashboardConfig } from "@/lib/dashboard-config";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  config: DashboardConfig;
  setConfig: (fn: (c: DashboardConfig) => DashboardConfig) => void;
}

const lbl = "font-mono text-[10px] uppercase tracking-wider text-muted-foreground";

export function SettingsDialog({ open, onOpenChange, config, setConfig }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  // Bookmarks and active panels are separate copies: editing a bookmark does not update a panel.
  // Send it to that panel again to apply the new URL, zoom, refresh, and crop settings.
  const updatePreset = (id: string, patch: Partial<AppPreset>) =>
    setConfig((c) => ({ ...c, presets: c.presets.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  const sendToPanel = (p: AppPreset, target: string) => {
    if (!isValidUrl(normalizeUrl(p.url)) || p.url.includes("YOUR-AGENCY")) {
      toast.error(`Add the real web address for ${p.name} first`);
      return;
    }
    const where = target === "new" ? "a new panel" : `panel ${config.panes.findIndex((x) => x.id === target) + 1}`;
    setConfig((c) => assignPreset(c, p.id, target));
    onOpenChange(false);
    toast.success(`${p.name} is now showing in ${where}`);
  };

  // Backup contains layout and URLs, not website passwords, cookies, or signed-in sessions.
  // Treat it as private if URLs contain internal addresses or access tokens.
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `command-center-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  // Import replaces the entire setup, rather than merging bookmarks or panels.
  const importJson = async (f: File) => {
    try {
      const parsed = parseConfig(JSON.parse(await f.text()));
      if (!parsed) throw new Error("bad");
      setConfig(() => parsed);
      toast.success("Configuration imported");
    } catch {
      toast.error("That file isn't a valid Command Center configuration");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Settings & URL Manager</DialogTitle>
          <DialogDescription>Your list of saved applications, shift rotation and configuration backup. Everything is stored on this device.</DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={lbl}>Saved applications</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, ...TEMPLATE_PRESETS.filter((t) => !c.presets.some((p) => p.id === t.id))] }))}>Restore templates</Button>
              <Button size="sm" onClick={() => setConfig((c) => ({ ...c, presets: [...c.presets, { id: newId(), name: "New Application", url: "https://", zoom: 100, refreshSec: 0, cropPx: 48 }] }))}><Plus className="mr-1 h-3.5 w-3.5" />Add</Button>
            </div>
          </div>
          <div className="grid grid-cols-[1.2fr_2fr_70px_80px_70px_150px_32px] gap-1.5 text-[11px] text-muted-foreground">
            <span>Name</span><span>URL (paste your org's login URL)</span><span>Zoom %</span><span>Refresh</span><span>Crop px</span><span>Show on dashboard</span><span />
          </div>
          {config.presets.map((p) => (
            <div key={p.id} className="grid grid-cols-[1.2fr_2fr_70px_80px_70px_150px_32px] items-center gap-1.5">
              <Input className="h-8 text-xs" value={p.name} onChange={(e) => updatePreset(p.id, { name: e.target.value })} />
              <Input className="h-8 font-mono text-xs" value={p.url} onChange={(e) => updatePreset(p.id, { url: e.target.value })} />
              <Input className="h-8 text-xs" type="number" min={75} max={125} value={p.zoom} onChange={(e) => updatePreset(p.id, { zoom: Math.max(75, Math.min(125, Number(e.target.value) || 100)) })} />
              <select className="h-8 rounded-md border border-input bg-background px-1 text-xs" value={p.refreshSec} onChange={(e) => updatePreset(p.id, { refreshSec: Number(e.target.value) })}>
                <option value={0}>Off</option><option value={30}>30s</option><option value={60}>1m</option><option value={300}>5m</option>
              </select>
              <Input className="h-8 text-xs" type="number" min={0} max={160} value={p.cropPx} onChange={(e) => updatePreset(p.id, { cropPx: Number(e.target.value) || 0 })} />
              <select aria-label={`Show ${p.name} in a panel`} className="h-8 rounded-md border border-primary/50 bg-primary/10 px-1 text-xs font-semibold text-primary" value="" onChange={(e) => e.target.value && sendToPanel(p, e.target.value)}>
                <option value="">Send to panel…</option>
                {config.panes.map((pane, i) => <option key={pane.id} value={pane.id}>Panel {i + 1} — {pane.title}</option>)}
                <option value="new">+ New panel</option>
              </select>
              <Button size="icon" variant="ghost" className="h-8 w-8" title={`Delete ${p.name}`} onClick={() => setConfig((c) => ({ ...c, presets: c.presets.filter((x) => x.id !== p.id) }))}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">This is your list of bookmarks. Saving one here does not put it on screen: use “Send to panel…” on its row, or the Source button on any panel.</p>
        </section>

        <section className="grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
          <div className="space-y-1">
            <span className={lbl}>Shift names (rotation order)</span>
            <Input className="h-8 text-xs" value={config.shift.names.join(",")} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, names: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } }))} />
          </div>
          <div className="space-y-1">
            <span className={lbl}>First shift starts on</span>
            <Input className="h-8 text-xs" type="date" value={config.shift.anchorDate} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, anchorDate: e.target.value } }))} />
          </div>
          <div className="space-y-1">
            <span className={lbl}>Shift change hour (0–23)</span>
            <Input className="h-8 text-xs" type="number" min={0} max={23} value={config.shift.startHour} onChange={(e) => setConfig((c) => ({ ...c, shift: { ...c.shift, startHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) } }))} />
          </div>
        </section>

        <section className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button size="sm" onClick={() => { setConfig((c) => ({ ...c, layout: "command", panes: demoPanes(), sizes: {} })); toast.success("Fire/EMS demo presets loaded"); }}><Zap className="mr-1.5 h-3.5 w-3.5" />Load Fire/EMS Demo Presets</Button>
          <Button size="sm" variant="secondary" onClick={exportJson}><Download className="mr-1.5 h-3.5 w-3.5" />Export JSON</Button>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="mr-1.5 h-3.5 w-3.5" />Import JSON</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
          <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => { if (confirm("Reset all panels, presets and layouts to defaults?")) setConfig(() => defaultConfig()); }}><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Reset everything</Button>
        </section>
      </DialogContent>
    </Dialog>
  );
}
