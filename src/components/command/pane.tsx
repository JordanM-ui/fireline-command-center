import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AppWindow, ArrowLeft, ChevronDown, ChevronUp, ExternalLink, GripVertical, Home, RefreshCw, ScissorsLineDashed, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEMO_LABELS, isValidUrl, normalizeUrl, presetPatch, type AppPreset, type DemoModule, type PaneConfig } from "@/lib/dashboard-config";
import { getDesktop } from "@/lib/desktop-bridge";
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
  /** False while the panel is kept running off screen (Single view). */
  visible: boolean;
  swapTargets: { id: string; title: string }[];
  onChange: (patch: Partial<PaneConfig>) => void;
  onSwap: (otherId: string) => void;
  onSavePreset: (name: string, url: string) => void;
  onRemove?: () => void;
  /** Present when this panel can be dragged to another place. */
  onDragStart?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}

const sel = "h-7 rounded-sm border border-border bg-background px-1.5 text-xs text-foreground";
const iconBtn = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent";
const heading = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

export function Pane({ pane, presets, visible, swapTargets, onChange, onSwap, onSavePreset, onRemove, onDragStart }: Props) {
  const [nonce, setNonce] = useState(0);
  const [load, setLoad] = useState<LoadState>("idle");
  const [problem, setProblem] = useState("");
  const [canGoBack, setCanGoBack] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(() => new Date());
  const holderRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef("");
  const url = pane.source.kind === "url" ? pane.source.url : "";
  const validUrl = pane.source.kind === "url" && isValidUrl(url);

  // Desktop app: the site is a real browser view placed over this panel (see desktop-bridge.ts).
  // Web browser: the site is an ordinary embedded frame, which many work sites refuse.
  const desktop = getDesktop();
  const native = Boolean(desktop) && validUrl;
  // Zoom is a percentage; "hide top bar" shifts the site upward without editing the site itself.
  const scale = pane.zoom / 100;
  const crop = pane.cropOn ? pane.cropPx : 0;

  const latest = useRef({ pane, url, scale, crop, visible, load, onChange });
  latest.current = { pane, url, scale, crop, visible, load, onChange };

  // Reload keeps the page the user is on in the desktop app. In a web browser it has to
  // start the frame again, which returns to the start page and can interrupt work in a site.
  const refresh = () => {
    setLastRefresh(new Date());
    setProblem("");
    if (desktop && native) { setLoad("loading"); desktop.command(pane.id, "reload"); }
    else setNonce((n) => n + 1);
  };
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!pane.refreshSec) return;
    const t = setInterval(() => refreshRef.current(), pane.refreshSec * 1000);
    return () => clearInterval(t);
  }, [pane.refreshSec]);

  // Web browser only: guess whether the embedded frame was refused.
  useEffect(() => {
    if (pane.source.kind !== "url") { setLoad("idle"); return; }
    if (!isValidUrl(url)) { setLoad("blocked"); return; }
    setLoad("loading");
    setProblem("");
    if (desktop) return;
    // 12 seconds is a fallback guess, not proof of blocking: cross-site failures are hidden.
    // A frame's load event also cannot prove success; the manual "Not loading?" control helps.
    const timer = setTimeout(() => setLoad((s) => (s === "loading" ? "blocked" : s)), 12000);
    return () => clearTimeout(timer);
  }, [url, nonce, pane.source.kind, desktop]);

  // Desktop only: tell the app where this panel's box is, so the site view sits exactly on it.
  const push = () => {
    const el = holderRef.current;
    const now = latest.current;
    if (!desktop || !el) return;
    const r = el.getBoundingClientRect();
    const state = {
      url: now.url,
      resumeUrl: now.pane.lastUrl,
      bounds: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      zoom: now.scale,
      crop: now.crop,
      visible: now.visible && now.load !== "blocked",
    };
    const key = JSON.stringify(state);
    if (key === sentRef.current) return;
    sentRef.current = key;
    desktop.sync(now.pane.id, state);
  };
  // Runs after every redraw: panels can move without changing size (for example after a swap).
  useLayoutEffect(() => { if (native) push(); });
  // Hiding happens in the same step as the next placement, so a panel that is only moving
  // (drag and drop, changing view) is hidden first and then shown in its new spot.
  useLayoutEffect(() => {
    if (!desktop || !native) return;
    return () => { sentRef.current = ""; desktop.hide(pane.id); };
  }, [desktop, native, pane.id]);
  useEffect(() => {
    const el = holderRef.current;
    if (!desktop || !native || !el) return;
    const observer = new ResizeObserver(push);
    observer.observe(el);
    window.addEventListener("resize", push);
    const stop = desktop.onEvent((event) => {
      if (event.id !== pane.id) return;
      if (event.canGoBack !== undefined) setCanGoBack(event.canGoBack);
      if (event.error) { setProblem(event.error); setLoad("blocked"); }
      else if (event.loading !== undefined) { setLoad(event.loading ? "loading" : "loaded"); if (!event.loading) setProblem(""); }
      // Remember the page the user moved to, so the panel reopens there next time.
      const now = latest.current;
      if (event.url && isValidUrl(event.url) && event.url !== (now.pane.lastUrl || now.url)) now.onChange({ lastUrl: event.url });
    });
    desktop.command(pane.id, "status");
    return () => { observer.disconnect(); window.removeEventListener("resize", push); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktop, native, pane.id]);

  // Picking the site that is already showing means "take me back to its start page".
  const change = (patch: Partial<PaneConfig>) => {
    if (desktop && native && patch.source?.kind === "url" && patch.source.url === url) desktop.command(pane.id, "home");
    onChange(patch);
  };

  const status =
    pane.source.kind === "demo" ? "ok" : pane.source.kind === "empty" ? "idle" : load === "loaded" ? "ok" : load === "loading" ? "warn" : "alert";
  const dotCls = { ok: "bg-status-ok", warn: "bg-status-warn animate-pulse", alert: "bg-status-alert", idle: "bg-status-idle" }[status];
  const frameStyle = { transformOrigin: "0 0", transform: `translateY(-${crop * scale}px) scale(${scale})`, width: `${100 / scale}%`, height: `calc(${100 / scale}% + ${crop}px)` };

  return (
    <div className="group/pane @container relative flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-border bg-card">
      {pane.collapsed ? (
        <button
          onClick={() => onChange({ collapsed: false })}
          title="Show this panel's bar again"
          className="absolute right-2 top-0 z-20 flex items-center gap-1.5 rounded-b-md border border-t-0 border-border bg-card/95 px-2 py-0.5 text-xs text-muted-foreground opacity-40 transition-opacity hover:opacity-100 group-hover/pane:opacity-100"
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", dotCls)} />{pane.title}<ChevronDown className="h-3.5 w-3.5" />
        </button>
      ) : (
        <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border bg-muted/60 px-1.5">
          {onDragStart && (
            <button type="button" onPointerDown={onDragStart} aria-label={`Move ${pane.title}`} title="Hold and drag to move this panel" className={cn(iconBtn, "cursor-grab touch-none active:cursor-grabbing")}>
              <GripVertical className="h-5 w-5" />
            </button>
          )}
          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", dotCls)} />
          <span className="min-w-12 flex-1 truncate text-sm font-semibold tracking-wide" title={pane.title}>{pane.title}</span>
          <SourcePicker pane={pane} presets={presets} onChange={change} onSavePreset={onSavePreset} />
          {native && <button className={iconBtn} title="Go back one page" disabled={!canGoBack} onClick={() => desktop?.command(pane.id, "back")}><ArrowLeft className="h-4 w-4" /></button>}
          <span className="hidden font-mono text-[11px] text-muted-foreground @5xl:inline" title="Last reloaded at">{lastRefresh.toTimeString().slice(0, 8)}</span>
          <button className={iconBtn} title="Reload this panel now" onClick={refresh}><RefreshCw className="h-4 w-4" /></button>
          <select className={cn(sel, "hidden @xl:block")} aria-label="Reload automatically" title="Reload automatically" value={pane.refreshSec} onChange={(e) => onChange({ refreshSec: Number(e.target.value) })}>
            <option value={0}>Auto-reload: off</option><option value={30}>Every 30 sec</option><option value={60}>Every minute</option><option value={300}>Every 5 min</option>
          </select>
          <div className="hidden w-20 items-center @3xl:flex" title="Make the content bigger or smaller">
            <Slider aria-label="Size" min={75} max={125} step={5} value={[pane.zoom]} onValueChange={(v) => onChange({ zoom: v[0] ?? 100 })} />
          </div>
          <span className="hidden w-9 text-right font-mono text-[11px] text-muted-foreground @3xl:inline">{pane.zoom}%</span>
          <button className={cn(iconBtn, pane.cropOn && "bg-primary/20 text-primary")} aria-pressed={pane.cropOn} title={pane.cropOn ? "Show the site's own top bar again" : "Hide the site's own top bar"} onClick={() => onChange({ cropOn: !pane.cropOn })}><ScissorsLineDashed className="h-4 w-4" /></button>
          <PaneOptions pane={pane} swapTargets={swapTargets} onChange={onChange} onSwap={onSwap} onRemove={onRemove} {...(native ? { onHome: () => desktop?.command(pane.id, "home") } : {})} {...(validUrl ? { onOpenWindow: () => openPopup(url, pane.title) } : {})} />
          <button className={iconBtn} title="Hide this bar" onClick={() => onChange({ collapsed: true })}><ChevronUp className="h-4 w-4" /></button>
        </div>
      )}

      <div ref={holderRef} className="relative min-h-0 flex-1 overflow-hidden">
        {pane.source.kind === "demo" && (
          <div key={nonce} className="h-full origin-top-left" style={frameStyle}>
            <DemoModuleView module={pane.source.module} />
          </div>
        )}
        {/* Desktop app: the real site is drawn on top of this box by electron/main.cjs.
            This message only shows while the site is hidden behind an open menu or window. */}
        {native && load !== "blocked" && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground">
            <AppWindow className="h-7 w-7" />
            <div className="text-base font-semibold text-foreground">{pane.title}</div>
            <div className="max-w-sm text-sm">{load === "loading" ? "Opening this site…" : "This site is tucked away while a menu or window is open. It comes right back when you close it."}</div>
          </div>
        )}
        {/* Web browser only: an ordinary embedded frame. */}
        {validUrl && !desktop && (
          <iframe
            key={nonce}
            src={url}
            title={pane.title}
            onLoad={() => setLoad("loaded")}
            className="absolute left-0 top-0 border-0 bg-background"
            style={frameStyle}
            allow="fullscreen; clipboard-read; clipboard-write; geolocation"
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}
        {pane.source.kind === "url" && load === "blocked" && (
          <BlockedFallback url={url} title={pane.title} valid={validUrl} desktop={Boolean(desktop)} problem={problem} onRetry={refresh} onDismiss={() => setLoad("loaded")} />
        )}
        {validUrl && !desktop && load === "loaded" && (
          <div className="pointer-events-none absolute bottom-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover/pane:pointer-events-auto group-hover/pane:opacity-100">
            <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => setLoad("blocked")}>Not loading?</Button>
            <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => openPopup(url, pane.title)}><ExternalLink className="mr-1 h-3.5 w-3.5" />Open in its own window</Button>
          </div>
        )}
        {pane.source.kind === "empty" && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-muted-foreground">
            <AppWindow className="h-8 w-8" />
            <div className="text-base">This panel is empty</div>
            <SourcePicker pane={pane} presets={presets} onChange={change} onSavePreset={onSavePreset} large />
          </div>
        )}
      </div>
    </div>
  );
}

function BlockedFallback({ url, title, valid, desktop, problem, onRetry, onDismiss }: { url: string; title: string; valid: boolean; desktop: boolean; problem: string; onRetry: () => void; onDismiss: () => void }) {
  const heading = !valid ? "This web address isn't finished yet" : desktop ? "We couldn't open this site" : "This site won't open inside a panel here";
  const text = !valid
    ? "Press Source at the top of this panel and paste the full address of your site (it starts with https://)."
    : desktop
      ? "Check that this computer is connected to the internet and that the web address is right, then try again."
      : "Many work sites don't allow themselves to be shown inside another page in a normal web browser. You can open it in its own window instead. The Command Center desktop app can show it right here.";
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/95 p-4 backdrop-blur-sm">
      <div className="max-w-md rounded-md border border-status-warn/40 bg-background p-5 text-center">
        <TriangleAlert className="mx-auto h-8 w-8 text-status-warn" />
        <div className="mt-2 text-base font-semibold">{heading}</div>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
        <div className="mt-2 truncate font-mono text-xs text-muted-foreground">{url}</div>
        {problem && <div className="mt-1 text-xs text-muted-foreground">Details: {problem}</div>}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {valid && <Button size="sm" onClick={onRetry}>Try again</Button>}
          {valid && <Button size="sm" variant="secondary" onClick={() => openPopup(url, title)}><ExternalLink className="mr-1.5 h-4 w-4" />Open in its own window</Button>}
          {valid && !desktop && <Button size="sm" variant="ghost" onClick={onDismiss}>It's working — hide this</Button>}
        </div>
      </div>
    </div>
  );
}

const pickRow = "flex w-full items-center gap-2 rounded-sm border border-border bg-background px-2.5 py-2 text-left hover:border-primary hover:bg-accent";

/** One place to choose what a panel shows: a saved site, a pasted link, or an example screen. */
function SourcePicker({ pane, presets, onChange, onSavePreset, large }: { pane: PaneConfig; presets: AppPreset[]; onChange: (p: Partial<PaneConfig>) => void; onSavePreset: (name: string, url: string) => void; large?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState("");
  const [draftName, setDraftName] = useState("");
  const [save, setSave] = useState(true);
  const [error, setError] = useState("");
  const currentUrl = pane.source.kind === "url" ? pane.source.url : "";

  const done = (label: string) => { setOpen(false); setError(""); toast.success(`Now showing ${label}`); };
  // Loading changes this panel immediately; saving also adds it to the saved sites list.
  // Address cleanup is shared with Settings through normalizeUrl in dashboard-config.ts.
  const loadLink = () => {
    const url = normalizeUrl(draftUrl);
    if (!isValidUrl(url)) { setError("That doesn't look like a web address. Try something like https://example.com"); return; }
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
          ? "inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          : "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm border border-border bg-background px-2 text-xs font-semibold text-foreground hover:border-primary hover:text-primary"}
      >
        <AppWindow className="h-4 w-4" />{large ? "Choose what to show" : "Source"}
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70vh] w-96 space-y-4 overflow-y-auto text-sm">
        <div className="space-y-1.5">
          <div className={heading}>Your saved sites</div>
          {presets.length === 0 && <div className="text-muted-foreground">Nothing saved yet. Add a site below.</div>}
          {presets.map((p) => (
            <button key={p.id} type="button" className={cn(pickRow, normalizeUrl(p.url) === currentUrl && "border-primary")} onClick={() => { onChange(presetPatch(p)); done(p.name); }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{p.name}</span>
                <span className="block truncate font-mono text-xs text-muted-foreground">{p.url}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="space-y-2 border-t border-border pt-3">
          <label htmlFor={`link-${pane.id}`} className={heading}>Add a new site</label>
          <Input id={`link-${pane.id}`} value={draftUrl} onChange={(e) => { setDraftUrl(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && loadLink()} placeholder="Paste the web address here" className="h-9 font-mono text-sm" />
          <Input aria-label="Name for this site" value={draftName} onChange={(e) => setDraftName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && loadLink()} placeholder="Give it a name (optional)" className="h-9 text-sm" />
          {error && <div className="text-destructive">{error}</div>}
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-muted-foreground">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="h-4 w-4 accent-primary" />Remember this site
            </label>
            <Button size="sm" className="h-9" onClick={loadLink}>Show it here</Button>
          </div>
          <p className="text-xs text-muted-foreground">Tip: to open on one exact page of a site, go to that page first, copy its address, and paste it here.</p>
        </div>
        <div className="space-y-1.5 border-t border-border pt-3">
          <div className={heading}>Example screens (sample data)</div>
          {(Object.keys(DEMO_LABELS) as DemoModule[]).map((m) => (
            <button key={m} type="button" className={cn(pickRow, pane.source.kind === "demo" && pane.source.module === m && "border-primary")} onClick={() => { onChange({ source: { kind: "demo", module: m }, title: DEMO_LABELS[m] }); done(DEMO_LABELS[m]); }}>
              <span className="truncate font-semibold text-foreground">{DEMO_LABELS[m]}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface OptionsProps {
  pane: PaneConfig;
  swapTargets: { id: string; title: string }[];
  onChange: (p: Partial<PaneConfig>) => void;
  onSwap: (otherId: string) => void;
  onRemove?: (() => void) | undefined;
  onHome?: () => void;
  onOpenWindow?: () => void;
}

function PaneOptions({ pane, swapTargets, onChange, onSwap, onRemove, onHome, onOpenWindow }: OptionsProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={iconBtn} title="More options for this panel" aria-label="More options for this panel"><SlidersHorizontal className="h-4 w-4" /></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4 text-sm">
        <div className="space-y-1.5">
          <label htmlFor={`name-${pane.id}`} className={heading}>Panel name</label>
          <Input id={`name-${pane.id}`} value={pane.title} onChange={(e) => onChange({ title: e.target.value })} className="h-9 text-sm" />
        </div>
        {swapTargets.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor={`swap-${pane.id}`} className={heading}>Swap position</label>
            <select id={`swap-${pane.id}`} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value="" onChange={(e) => { if (e.target.value) { onSwap(e.target.value); setOpen(false); } }}>
              <option value="">Trade places with…</option>
              {swapTargets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">The two panels trade places. What they show stays the same. You can also drag a panel by the six dots at its top-left corner.</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1.5">
            <span className={heading}>Auto-reload</span>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={pane.refreshSec} onChange={(e) => onChange({ refreshSec: Number(e.target.value) })}>
              <option value={0}>Off</option><option value={30}>Every 30 sec</option><option value={60}>Every minute</option><option value={300}>Every 5 min</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className={heading}>Size</span>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={pane.zoom} onChange={(e) => onChange({ zoom: Number(e.target.value) })}>
              {[75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125].map((z) => <option key={z} value={z}>{z}%</option>)}
            </select>
          </label>
        </div>
        <div className="space-y-1.5">
          <label className="flex justify-between"><span className={heading}>Hide the site's top bar</span><span className="font-mono text-xs text-muted-foreground">{pane.cropPx}px</span></label>
          <Slider aria-label="How much of the top to hide" min={20} max={160} step={2} value={[pane.cropPx]} onValueChange={(v) => onChange({ cropPx: v[0] ?? 48, cropOn: true })} />
          <p className="text-xs text-muted-foreground">Slide right to hide more of the top of the site. Turn it on or off with the scissors button.</p>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {onHome && <Button size="sm" variant="secondary" onClick={() => { onHome(); setOpen(false); }}><Home className="mr-1.5 h-4 w-4" />Back to start page</Button>}
          {onOpenWindow && <Button size="sm" variant="secondary" onClick={() => { onOpenWindow(); setOpen(false); }}><ExternalLink className="mr-1.5 h-4 w-4" />Open in its own window</Button>}
          <Button size="sm" variant="secondary" onClick={() => { onChange({ source: { kind: "empty" } }); setOpen(false); }}>Empty this panel</Button>
          {onRemove && <Button size="sm" variant="destructive" onClick={onRemove}><X className="mr-1 h-4 w-4" />Remove panel</Button>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
