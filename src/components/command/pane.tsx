import { useEffect, useRef, useState } from "react";
import { AppWindow, ArrowLeftRight, ChevronDown, ChevronUp, Crop, ExternalLink, RefreshCw, Settings2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEMO_LABELS, isValidUrl, normalizeUrl, presetPatch, type AppPreset, type DemoModule, type PaneConfig } from "@/lib/dashboard-config";
import { DemoModuleView } from "./demo-modules";

type LoadState = "idle" | "loading" | "loaded" | "blocked";

export function openPopup(url: string, title: string) {
  const w = Math.min(1600, window.screen.availWidth - 80);
  const h = Math.min(1000, window.screen.availHeight - 80);
  window.open(url, `occ-${title.replace(/\W+/g, "-")}`, `popup=yes,width=${w},height=${h},left=40,top=40,menubar=no,toolbar=no,location=no,status=no`);
}

interface Props {
  pane: PaneConfig;
  presets: AppPreset[];
  editMode: boolean;
  swapTargets: { id: string; title: string }[];
  onChange: (patch: Partial<PaneConfig>) => void;
  onSwap: (otherId: string) => void;
  onSavePreset: (name: string, url: string) => void;
  onRemove?: () => void;
}

const sel = "h-6 rounded-sm border border-border bg-background px-1 font-mono text-[10px] text-foreground";
const iconBtn = "inline-flex h-6 w-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground";

export function Pane({ pane, presets, editMode, swapTargets, onChange, onSwap, onSavePreset, onRemove }: Props) {
  const [nonce, setNonce] = useState(0);
  const [load, setLoad] = useState<LoadState>("idle");
  const [lastRefresh, setLastRefresh] = useState(() => new Date());
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = pane.source.kind === "url" ? pane.source.url : "";

  // A new iframe key forces a full reload; auto-refresh can interrupt work inside a site.
  const refresh = () => { setNonce((n) => n + 1); setLastRefresh(new Date()); };

  useEffect(() => {
    if (!pane.refreshSec) return;
    const t = setInterval(refresh, pane.refreshSec * 1000);
    return () => clearInterval(t);
  }, [pane.refreshSec]);

  useEffect(() => {
    if (pane.source.kind !== "url") { setLoad("idle"); return; }
    if (!isValidUrl(url)) { setLoad("blocked"); return; }
    setLoad("loading");
    // 12 seconds is a fallback guess, not proof of blocking: cross-site failures are hidden.
    // An iframe load event also cannot prove success; the manual "Not loading?" control helps.
    timeoutRef.current = setTimeout(() => setLoad((s) => (s === "loading" ? "blocked" : s)), 12000);
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, [url, nonce, pane.source.kind]);

  const status =
    pane.source.kind === "demo" ? "ok" : pane.source.kind === "empty" ? "idle" : load === "loaded" ? "ok" : load === "loading" ? "warn" : "alert";
  const dotCls = { ok: "bg-status-ok", warn: "bg-status-warn animate-pulse", alert: "bg-status-alert", idle: "bg-status-idle" }[status];
  // Zoom is a percentage; crop moves the whole view upward, without editing the external site.
  const scale = pane.zoom / 100;
  const crop = pane.cropOn ? pane.cropPx : 0;

  return (
    <div className="group/pane relative flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-border bg-card">
      {pane.collapsed ? (
        <button
          onClick={() => onChange({ collapsed: false })}
          className="absolute right-2 top-0 z-20 flex items-center gap-1.5 rounded-b-md border border-t-0 border-border bg-card/95 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground opacity-40 transition-opacity hover:opacity-100 group-hover/pane:opacity-100"
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", dotCls)} />{pane.title}<ChevronDown className="h-3 w-3" />
        </button>
      ) : (
        <div className="flex h-8 shrink-0 items-center gap-1 border-b border-border bg-muted/60 px-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dotCls)} />
          {editMode ? (
            <input value={pane.title} onChange={(e) => onChange({ title: e.target.value })} className="h-6 min-w-0 flex-1 rounded-sm border border-input bg-background px-1.5 text-xs font-semibold outline-hidden focus:border-ring" />
          ) : (
            <span className="min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide">{pane.title}</span>
          )}
          {editMode && swapTargets.length > 0 && (
            <label className="flex items-center gap-1 text-muted-foreground" title="Trade places with another panel (does not change what either panel shows)">
              <ArrowLeftRight className="h-3 w-3" />
              <select className={sel} value="" onChange={(e) => e.target.value && onSwap(e.target.value)}>
                <option value="">Swap position…</option>
                {swapTargets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          )}
          <SourcePicker pane={pane} presets={presets} onChange={onChange} onSavePreset={onSavePreset} />
          <span className="hidden font-mono text-[10px] text-muted-foreground xl:inline" title="Last refresh">
            {lastRefresh.toTimeString().slice(0, 8)}
          </span>
          <button className={iconBtn} title="Refresh now" onClick={refresh}><RefreshCw className="h-3.5 w-3.5" /></button>
          <select className={sel} title="Auto-refresh" value={pane.refreshSec} onChange={(e) => onChange({ refreshSec: Number(e.target.value) })}>
            <option value={0}>Off</option><option value={30}>30s</option><option value={60}>1m</option><option value={300}>5m</option>
          </select>
          <div className="hidden w-20 items-center gap-1 lg:flex" title="Zoom">
            <Slider min={75} max={125} step={5} value={[pane.zoom]} onValueChange={(v) => onChange({ zoom: v[0] ?? 100 })} />
          </div>
          <span className="w-8 text-right font-mono text-[10px] text-muted-foreground">{pane.zoom}%</span>
          <button className={cn(iconBtn, pane.cropOn && "bg-primary/20 text-primary")} title={`Crop top header (${pane.cropPx}px)`} onClick={() => onChange({ cropOn: !pane.cropOn })}><Crop className="h-3.5 w-3.5" /></button>
          <PaneSettings pane={pane} onChange={onChange} onRemove={onRemove} />
          <button className={iconBtn} title="Collapse header" onClick={() => onChange({ collapsed: true })}><ChevronUp className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {pane.source.kind === "demo" && (
          <div key={nonce} className="h-full origin-top-left" style={{ transform: `translateY(-${crop * scale}px) scale(${scale})`, width: `${100 / scale}%`, height: `calc(${100 / scale}% + ${crop}px)` }}>
            <DemoModuleView module={pane.source.module} />
          </div>
        )}
        {/* External sites live here. Electron removes frame restrictions in electron/main.cjs, not here. */}
        {pane.source.kind === "url" && isValidUrl(url) && (
          <iframe
            key={nonce}
            src={url}
            title={pane.title}
            onLoad={() => setLoad("loaded")}
            className="absolute left-0 top-0 border-0 bg-background"
            style={{ transformOrigin: "0 0", transform: `translateY(-${crop * scale}px) scale(${scale})`, width: `${100 / scale}%`, height: `calc(${100 / scale}% + ${crop}px)` }}
            allow="fullscreen; clipboard-read; clipboard-write; geolocation"
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}
        {pane.source.kind === "url" && load === "blocked" && (
          <BlockedFallback url={url} title={pane.title} valid={isValidUrl(url)} onRetry={refresh} onDismiss={() => setLoad("loaded")} />
        )}
        {pane.source.kind === "url" && load === "loaded" && (
          <div className="pointer-events-none absolute bottom-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover/pane:pointer-events-auto group-hover/pane:opacity-100">
            <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={() => setLoad("blocked")}>Not loading?</Button>
            <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={() => openPopup(url, pane.title)}><ExternalLink className="mr-1 h-3 w-3" />Popup</Button>
          </div>
        )}
        {pane.source.kind === "empty" && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-muted-foreground">
            <AppWindow className="h-6 w-6" />
            <div className="text-sm">Nothing is showing in this panel yet</div>
            <SourcePicker pane={pane} presets={presets} onChange={onChange} onSavePreset={onSavePreset} large />
          </div>
        )}
      </div>
    </div>
  );
}

function BlockedFallback({ url, title, valid, onRetry, onDismiss }: { url: string; title: string; valid: boolean; onRetry: () => void; onDismiss: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/95 p-4 backdrop-blur-sm">
      <div className="max-w-md rounded-md border border-status-warn/40 bg-background p-4 text-center">
        <ShieldAlert className="mx-auto h-7 w-7 text-status-warn" />
        <div className="mt-2 text-sm font-semibold">{valid ? "Embedded preview blocked" : "Invalid or placeholder URL"}</div>
        <p className="mt-1 text-xs text-muted-foreground">
          {valid
            ? "This site didn't load inside the panel. Browser frame security (X-Frame-Options / CSP frame-ancestors) usually prevents enterprise apps from being embedded. Open it in a borderless popup window instead."
            : "Use the Source button on this panel and paste your organization's full login link (starting with https://)."}
        </p>
        <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{url}</div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {valid && <Button size="sm" onClick={() => openPopup(url, title)}><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Launch in Borderless Popup Window</Button>}
          {valid && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
          {valid && <Button size="sm" variant="ghost" onClick={onDismiss}>It loaded — hide</Button>}
        </div>
      </div>
    </div>
  );
}

const pickRow = "flex w-full items-center gap-2 rounded-sm border border-border bg-background px-2 py-1.5 text-left hover:border-primary hover:bg-accent";

/** One place to choose what a panel shows: a saved application, a pasted link, or a demo module. */
function SourcePicker({ pane, presets, onChange, onSavePreset, large }: { pane: PaneConfig; presets: AppPreset[]; onChange: (p: Partial<PaneConfig>) => void; onSavePreset: (name: string, url: string) => void; large?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState("");
  const [draftName, setDraftName] = useState("");
  const [save, setSave] = useState(true);
  const [error, setError] = useState("");
  const currentUrl = pane.source.kind === "url" ? pane.source.url : "";

  const done = (label: string) => { setOpen(false); setError(""); toast.success(`Now showing ${label}`); };
  // Loading changes this panel immediately; saving also adds a bookmark for other panels.
  // URL cleanup is shared with Settings through normalizeUrl in dashboard-config.ts.
  const loadLink = () => {
    const url = normalizeUrl(draftUrl);
    if (!isValidUrl(url)) { setError("That doesn't look like a web address. Paste a link such as https://example.com"); return; }
    const name = draftName.trim() || new URL(url).hostname.replace(/^www\./, "");
    onChange({ title: name, source: { kind: "url", url } });
    if (save && !presets.some((p) => normalizeUrl(p.url) === url)) onSavePreset(name, url);
    setDraftUrl(""); setDraftName("");
    done(name);
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setDraftUrl(currentUrl); setError(""); } }}>
      <PopoverTrigger
        title="Choose what this panel shows"
        className={large
          ? "inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          : "inline-flex h-6 shrink-0 items-center gap-1 rounded-sm border border-border bg-background px-1.5 font-mono text-[10px] uppercase tracking-wider text-foreground hover:border-primary hover:text-primary"}
      >
        <AppWindow className={large ? "h-3.5 w-3.5" : "h-3 w-3"} />{large ? "Choose what to show" : "Source"}
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70vh] w-80 space-y-3 overflow-y-auto text-xs">
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Saved applications</div>
          {presets.length === 0 && <div className="text-muted-foreground">None saved yet. Paste a link below to add one.</div>}
          {presets.map((p) => (
            <button key={p.id} type="button" className={cn(pickRow, normalizeUrl(p.url) === currentUrl && "border-primary")} onClick={() => { onChange(presetPatch(p)); done(p.name); }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{p.name}</span>
                <span className="block truncate font-mono text-[10px] text-muted-foreground">{p.url}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="space-y-1.5 border-t border-border pt-3">
          <label htmlFor={`link-${pane.id}`} className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Paste a new link</label>
          <Input id={`link-${pane.id}`} value={draftUrl} onChange={(e) => { setDraftUrl(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && loadLink()} placeholder="https://…" className="h-8 font-mono text-xs" />
          <Input aria-label="Name for this link" value={draftName} onChange={(e) => setDraftName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && loadLink()} placeholder="Name (optional)" className="h-8 text-xs" />
          {error && <div className="text-destructive">{error}</div>}
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-muted-foreground">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="accent-primary" />Keep in saved applications
            </label>
            <Button size="sm" className="h-8" onClick={loadLink}>Show in panel</Button>
          </div>
        </div>
        <div className="space-y-1.5 border-t border-border pt-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Built-in demo modules</div>
          {(Object.keys(DEMO_LABELS) as DemoModule[]).map((m) => {
            const name = DEMO_LABELS[m].replace(" (Demo)", "");
            return (
              <button key={m} type="button" className={cn(pickRow, pane.source.kind === "demo" && pane.source.module === m && "border-primary")} onClick={() => { onChange({ source: { kind: "demo", module: m }, title: name }); done(name); }}>
                <span className="truncate font-semibold text-foreground">{DEMO_LABELS[m]}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function PaneSettings({ pane, onChange, onRemove }: { pane: PaneConfig; onChange: (p: Partial<PaneConfig>) => void; onRemove?: (() => void) | undefined }) {
  return (
    <Popover>
      <PopoverTrigger className={iconBtn} title="Panel settings"><Settings2 className="h-3.5 w-3.5" /></PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 text-xs">
        <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Panel settings</div>
        <div className="space-y-1">
          <label className="flex justify-between text-muted-foreground"><span>Top-crop offset</span><span className="font-mono">{pane.cropPx}px</span></label>
          <Slider min={20} max={120} step={2} value={[pane.cropPx]} onValueChange={(v) => onChange({ cropPx: v[0] ?? 48 })} />
        </div>
        <div className="flex justify-between gap-2 pt-1">
          <Button size="sm" variant="secondary" onClick={() => onChange({ source: { kind: "empty" } })}>Clear source</Button>
          {onRemove && <Button size="sm" variant="destructive" onClick={onRemove}><X className="mr-1 h-3 w-3" />Remove panel</Button>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
