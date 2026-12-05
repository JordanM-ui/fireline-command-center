import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, Crop, ExternalLink, RefreshCw, Settings2, ShieldAlert, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEMO_LABELS, type AppPreset, type DemoModule, type PaneConfig } from "@/lib/dashboard-config";
import { DemoModuleView } from "./demo-modules";

type LoadState = "idle" | "loading" | "loaded" | "blocked";

export function openPopup(url: string, title: string) {
  const w = Math.min(1600, window.screen.availWidth - 80);
  const h = Math.min(1000, window.screen.availHeight - 80);
  window.open(url, `occ-${title.replace(/\W+/g, "-")}`, `popup=yes,width=${w},height=${h},left=40,top=40,menubar=no,toolbar=no,location=no,status=no`);
}

const isValidUrl = (u: string) => {
  try { const x = new URL(u); return x.protocol === "http:" || x.protocol === "https:"; } catch { return false; }
};

interface Props {
  pane: PaneConfig;
  presets: AppPreset[];
  editMode: boolean;
  swapTargets: { id: string; title: string }[];
  onChange: (patch: Partial<PaneConfig>) => void;
  onSwap: (otherId: string) => void;
  onRemove?: () => void;
}

const sel = "h-6 rounded-sm border border-border bg-background px-1 font-mono text-[10px] text-foreground";
const iconBtn = "inline-flex h-6 w-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground";

export function Pane({ pane, presets, editMode, swapTargets, onChange, onSwap, onRemove }: Props) {
  const [nonce, setNonce] = useState(0);
  const [load, setLoad] = useState<LoadState>("idle");
  const [lastRefresh, setLastRefresh] = useState(() => new Date());
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = pane.source.kind === "url" ? pane.source.url : "";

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
    timeoutRef.current = setTimeout(() => setLoad((s) => (s === "loading" ? "blocked" : s)), 12000);
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, [url, nonce, pane.source.kind]);

  const status =
    pane.source.kind === "demo" ? "ok" : pane.source.kind === "empty" ? "idle" : load === "loaded" ? "ok" : load === "loading" ? "warn" : "alert";
  const dotCls = { ok: "bg-status-ok", warn: "bg-status-warn animate-pulse", alert: "bg-status-alert", idle: "bg-status-idle" }[status];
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
            <label className="flex items-center gap-1 text-muted-foreground" title="Swap with another panel">
              <ArrowLeftRight className="h-3 w-3" />
              <select className={sel} value="" onChange={(e) => e.target.value && onSwap(e.target.value)}>
                <option value="">Swap…</option>
                {swapTargets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          )}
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
          <PaneSettings pane={pane} presets={presets} onChange={onChange} onRemove={onRemove} />
          <button className={iconBtn} title="Collapse header" onClick={() => onChange({ collapsed: true })}><ChevronUp className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {pane.source.kind === "demo" && (
          <div key={nonce} className="h-full origin-top-left" style={{ transform: `translateY(-${crop * scale}px) scale(${scale})`, width: `${100 / scale}%`, height: `calc(${100 / scale}% + ${crop}px)` }}>
            <DemoModuleView module={pane.source.module} />
          </div>
        )}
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
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <Settings2 className="h-6 w-6" />
            <div className="text-sm">No source assigned</div>
            <div className="text-xs">Use the gear icon to load a URL, saved app or demo module.</div>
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
            : "Paste your organization's full login URL (starting with https://) in panel settings."}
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

function PaneSettings({ pane, presets, onChange, onRemove }: { pane: PaneConfig; presets: AppPreset[]; onChange: (p: Partial<PaneConfig>) => void; onRemove?: (() => void) | undefined }) {
  const [draftUrl, setDraftUrl] = useState(pane.source.kind === "url" ? pane.source.url : "");
  return (
    <Popover>
      <PopoverTrigger className={iconBtn} title="Panel settings"><Settings2 className="h-3.5 w-3.5" /></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 text-xs">
        <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Panel source</div>
        <div className="space-y-1">
          <label className="text-muted-foreground">Custom URL</label>
          <div className="flex gap-1">
            <Input value={draftUrl} onChange={(e) => setDraftUrl(e.target.value)} placeholder="https://…" className="h-8 text-xs" />
            <Button size="sm" className="h-8" onClick={() => onChange({ source: { kind: "url", url: draftUrl.trim() } })}>Load</Button>
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-muted-foreground">Saved application</label>
          <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value="" onChange={(e) => {
            const p = presets.find((x) => x.id === e.target.value);
            if (p) { setDraftUrl(p.url); onChange({ title: p.name, source: { kind: "url", url: p.url }, zoom: p.zoom, refreshSec: p.refreshSec, cropPx: p.cropPx, cropOn: p.cropPx > 0 }); }
          }}>
            <option value="">Choose…</option>
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-muted-foreground">Built-in demo module</label>
          <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value={pane.source.kind === "demo" ? pane.source.module : ""} onChange={(e) => {
            const m = e.target.value as DemoModule | "";
            if (m) onChange({ source: { kind: "demo", module: m }, title: DEMO_LABELS[m].replace(" (Demo)", "") });
          }}>
            <option value="">—</option>
            {(Object.keys(DEMO_LABELS) as DemoModule[]).map((m) => <option key={m} value={m}>{DEMO_LABELS[m]}</option>)}
          </select>
        </div>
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
