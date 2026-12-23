import { z } from "zod";

// Shared settings model: add new panel options here, then expose them in pane.tsx.
export type DemoModule = "cad" | "roster" | "analytics";
export type PaneSource =
  | { kind: "demo"; module: DemoModule }
  | { kind: "url"; url: string }
  | { kind: "empty" };

export interface PaneConfig {
  id: string;
  title: string;
  source: PaneSource;
  zoom: number;
  refreshSec: number;
  collapsed: boolean;
  /** Desktop app only: the page this panel was last on, so it reopens there. "" = use the start address. */
  lastUrl: string;
}

export type LayoutId = "command" | "quad" | "columns" | "focus";

export interface AppPreset {
  id: string;
  name: string;
  url: string;
  zoom: number;
  refreshSec: number;
}

export interface DashboardConfig {
  version: 1;
  deptTitle: string;
  layout: LayoutId;
  panes: PaneConfig[];
  presets: AppPreset[];
  views: CustomView[];
  sizes: Record<string, Record<string, number>>;
  focusIndex: number;
  shift: { anchorDate: string; startHour: number; names: string[] };
}

// Visible panel counts. Keep these in sync with the grids in command-center.tsx.
export const LAYOUT_SLOTS: Record<LayoutId, number> = { command: 3, quad: 4, columns: 3, focus: 99 };

// Names of the built-in example screens (all sample data).
export const DEMO_LABELS: Record<DemoModule, string> = {
  cad: "Dispatch Calls",
  roster: "Staffing & Roster",
  analytics: "Incident Charts",
};

// Plain names for the top-bar view buttons and for where each panel sits in that view.
export const LAYOUT_LABELS: Record<LayoutId, string> = { command: "Split", quad: "Grid", columns: "Columns", focus: "Single" };
const SLOT_NAMES: Record<Exclude<LayoutId, "focus">, string[]> = {
  command: ["Left", "Top right", "Bottom right"],
  quad: ["Top left", "Top right", "Bottom left", "Bottom right"],
  columns: ["Left", "Middle", "Right"],
};
/** Where panel number `index` sits on screen, or null when this view has no room for it. */
export function slotName(layout: LayoutId, index: number): string | null {
  if (layout === "focus") return `Tab ${index + 1}`;
  return SLOT_NAMES[layout][index] ?? null;
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function makePane(partial: Partial<PaneConfig> = {}): PaneConfig {
  return {
    id: newId(),
    title: "Empty panel",
    source: { kind: "empty" },
    zoom: 100,
    refreshSec: 0,
    collapsed: false,
    lastUrl: "",
    ...cleanPane(partial),
  };
}

// Starter bookmarks only; YOUR-AGENCY links must be replaced before use.
export const TEMPLATE_PRESETS: AppPreset[] = [
  { id: "tpl-imagetrend", name: "ImageTrend Elite", url: "https://YOUR-AGENCY.imagetrendelite.com/Elite/", zoom: 100, refreshSec: 300 },
  { id: "tpl-tyler", name: "Tyler Technologies Web CAD", url: "https://YOUR-AGENCY.tylertech.cloud/CAD/", zoom: 100, refreshSec: 60 },
  { id: "tpl-telestaff", name: "UKG TeleStaff", url: "https://YOUR-AGENCY.telestaff.net/", zoom: 100, refreshSec: 300 },
];

export function demoPanes(): PaneConfig[] {
  return [
    makePane({ title: "Active CAD Dispatch", source: { kind: "demo", module: "cad" } }),
    makePane({ title: "Staffing & Roster Monitor", source: { kind: "demo", module: "roster" } }),
    makePane({ title: "EMS & Incident Analytics", source: { kind: "demo", module: "analytics" } }),
    makePane({ title: "Auxiliary Panel" }),
  ];
}

// First-run/reset defaults only. Existing saved setups override these values.
export function defaultConfig(): DashboardConfig {
  return {
    version: 1,
    deptTitle: "Metro Fire Rescue · Command",
    layout: "command",
    panes: demoPanes(),
    presets: TEMPLATE_PRESETS.map((p) => ({ ...p })),
    views: [],
    sizes: {},
    focusIndex: 0,
    shift: { anchorDate: "2026-01-01", startHour: 7, names: ["A", "B", "C"] },
  };
}

/** 24-on / 48-off rotation from an anchor date where the first shift starts. */
export function activeShift(now: Date, shift: DashboardConfig["shift"]): string {
  const anchor = new Date(`${shift.anchorDate}T00:00:00`);
  anchor.setHours(shift.startHour);
  const days = Math.floor((now.getTime() - anchor.getTime()) / 86_400_000);
  const n = shift.names.length || 1;
  const idx = ((days % n) + n) % n;
  return shift.names[idx] ?? "A";
}

// Used for both saved settings and JSON imports. This fills defaults, not a full schema validation.
export function parseConfig(raw: unknown): DashboardConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<DashboardConfig>;
  if (!Array.isArray(c.panes) || c.panes.length === 0) return null;
  const base = defaultConfig();
  return {
    ...base,
    ...c,
    version: 1,
    panes: c.panes.map((p) => makePane(p)),
    presets: Array.isArray(c.presets) ? c.presets.map(cleanPreset) : base.presets,
    views: Array.isArray(c.views) ? c.views.map(parseView).filter((v): v is CustomView => v !== null) : [],
    sizes: c.sizes ?? {},
    shift: { ...base.shift, ...(c.shift ?? {}) },
  };
}

// Changing this key hides existing saved setups; export a backup before changing it.
export const STORAGE_KEY = "occ-dashboard-config-v1";

export function isValidUrl(u: string): boolean {
  try {
    const x = new URL(u);
    return x.protocol === "http:" || x.protocol === "https:";
  } catch {
    return false;
  }
}

/** Accepts a bare address, a full link, or a pasted <iframe> embed snippet and returns a loadable URL. */
export function normalizeUrl(input: string): string {
  let s = input.trim();
  const embed = /<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(s);
  if (embed?.[1]) s = embed[1].replace(/&amp;/g, "&").trim();
  if (!s) return "";
  if (s.startsWith("//")) return `https:${s}`;
  if (/^https?:\/\//i.test(s)) return s;
  const local = /^(localhost|\d{1,3}(\.\d{1,3}){3})(:|\/|$)/i.test(s);
  return `${local ? "http" : "https"}://${s}`;
}

/** The panel settings a saved application applies when it is shown in a panel. */
// Keep preset-to-panel changes here so Settings and the Source picker behave alike.
export function presetPatch(p: AppPreset): Partial<PaneConfig> {
  return { title: p.name, source: { kind: "url", url: normalizeUrl(p.url) }, zoom: p.zoom, refreshSec: p.refreshSec, lastUrl: "" };
}

/** Every panel change goes through here: choosing something new to show forgets the old "last page". */
export function applyPanePatch(pane: PaneConfig, patch: Partial<PaneConfig>): PaneConfig {
  return { ...pane, ...patch, ...(patch.source && patch.lastUrl === undefined ? { lastUrl: "" } : {}) };
}

// A panel outside the current view is revealed: the fourth uses Grid; later ones use Single.
function reveal(c: DashboardConfig, panes: PaneConfig[], index: number): DashboardConfig {
  let layout = c.layout;
  if (index >= LAYOUT_SLOTS[layout]) layout = index < LAYOUT_SLOTS.quad ? "quad" : "focus";
  return { ...c, panes, layout, focusIndex: layout === "focus" ? index : c.focusIndex };
}

/** Adds an empty panel at the end and switches view if needed so the new panel is on screen. */
export function addPane(c: DashboardConfig): DashboardConfig {
  const panes = [...c.panes, makePane({ title: `Panel ${c.panes.length + 1}` })];
  return reveal(c, panes, panes.length - 1);
}

/** Drag and drop: lifts the panel out of position `from` and drops it at `to`; the ones in between shift over. */
export function movePane(c: DashboardConfig, from: number, to: number): DashboardConfig {
  if (from === to || !c.panes[from] || !c.panes[to]) return c;
  const panes = [...c.panes];
  const [moved] = panes.splice(from, 1);
  if (!moved) return c;
  panes.splice(to, 0, moved);
  return { ...c, panes };
}

/**
 * Shows a saved application in an existing panel, or in a new one ("new").
 * If that panel is not visible in the current layout, switches to the smallest layout that shows it.
 */
export function assignPreset(c: DashboardConfig, presetId: string, target: string): DashboardConfig {
  const preset = c.presets.find((p) => p.id === presetId);
  if (!preset) return c;
  const patch = presetPatch(preset);
  let panes: PaneConfig[];
  let index: number;
  if (target === "new") {
    panes = [...c.panes, makePane(patch)];
    index = panes.length - 1;
  } else {
    index = c.panes.findIndex((p) => p.id === target);
    if (index < 0) return c;
    panes = c.panes.map((p) => (p.id === target ? applyPanePatch(p, patch) : p));
  }
  return reveal(c, panes, index);
}

/** A named view is a portable panel arrangement, not a copy of account sign-ins or shift settings. */
export interface CustomView {
  id: string;
  name: string;
  layout: LayoutId;
  panes: PaneConfig[];
  presets: AppPreset[];
  sizes: DashboardConfig["sizes"];
  focusIndex: number;
}

// Copy only supported fields. This also drops retired options from old backups and saved setups.
function cleanPane(p: Partial<PaneConfig>): Partial<PaneConfig> {
  const { id, title, source, zoom, refreshSec, collapsed, lastUrl } = p;
  return Object.fromEntries(Object.entries({ id, title, source, zoom, refreshSec, collapsed, lastUrl }).filter(([, v]) => v !== undefined));
}
function cleanPreset(p: AppPreset): AppPreset {
  return { id: p.id, name: p.name, url: p.url, zoom: p.zoom, refreshSec: p.refreshSec };
}

const webAddress = z.string().refine(isValidUrl);
const paneSchema = z.object({
  id: z.string().min(1).max(64), title: z.string().max(200),
  source: z.discriminatedUnion("kind", [z.object({ kind: z.literal("empty") }), z.object({ kind: z.literal("demo"), module: z.enum(["cad", "roster", "analytics"]) }), z.object({ kind: z.literal("url"), url: webAddress })]),
  zoom: z.number().min(75).max(125), refreshSec: z.number().int().min(0).max(86400), collapsed: z.boolean(), lastUrl: z.string().default(""),
});
const viewSchema = z.object({
  id: z.string().min(1).max(64), name: z.string().trim().min(1).max(100), layout: z.enum(["command", "quad", "columns", "focus"]),
  panes: z.array(paneSchema).min(1).max(99).refine((p) => new Set(p.map((x) => x.id)).size === p.length),
  presets: z.array(z.object({ id: z.string().min(1), name: z.string().max(200), url: webAddress, zoom: z.number().min(75).max(125), refreshSec: z.number().int().min(0).max(86400) })).max(200),
  sizes: z.record(z.string(), z.record(z.string(), z.number().min(0).max(100))), focusIndex: z.number().int().min(0).max(98),
});
/** Validate files before using them; malformed files cannot replace the user's working setup. */
export function parseView(raw: unknown): CustomView | null {
  const result = viewSchema.safeParse(raw);
  return result.success ? { ...result.data, panes: result.data.panes.map((p) => ({ ...p, lastUrl: "" })) } : null;
}
/** Save the arrangement and its starting pages; only sites used in this view travel with it. */
export function captureView(c: DashboardConfig, name: string, id = newId()): CustomView {
  const urls = new Set(c.panes.flatMap((p) => p.source.kind === "url" ? [normalizeUrl(p.source.url)] : []));
  return { id, name: name.trim(), layout: c.layout, panes: c.panes.map((p) => ({ ...p, source: { ...p.source }, lastUrl: "" })), presets: c.presets.filter((p) => urls.has(normalizeUrl(p.url))).map(cleanPreset), sizes: structuredClone(c.sizes), focusIndex: c.focusIndex };
}
/** Switching views changes all panels together, while keeping the library and personal settings. */
export function applyView(c: DashboardConfig, view: CustomView): DashboardConfig {
  return { ...c, layout: view.layout, panes: view.panes.map((p) => ({ ...p, source: { ...p.source }, lastUrl: "" })), sizes: structuredClone(view.sizes), focusIndex: Math.min(view.focusIndex, view.panes.length - 1), presets: [...c.presets, ...view.presets.filter((p) => !c.presets.some((s) => normalizeUrl(s.url) === normalizeUrl(p.url))).map((p) => ({ ...p, id: newId() }))] };
}
/** One view file adds to the library; it never replaces settings or imports browser sessions. */
export function importView(c: DashboardConfig, raw: unknown): DashboardConfig | null {
  const file = raw as { format?: unknown; view?: unknown } | null;
  if (!file || file.format !== "command-center-view-v1") return null;
  const view = parseView(file.view);
  return view ? { ...c, views: [...c.views, { ...view, id: newId(), panes: view.panes.map((p) => ({ ...p, id: newId() })) }] } : null;
}
/** Missing templates can be restored, but existing entries are never duplicated or overwritten. */
export function restoreExampleSites(c: DashboardConfig): DashboardConfig {
  return { ...c, presets: [...c.presets, ...TEMPLATE_PRESETS.filter((t) => !c.presets.some((p) => p.id === t.id || normalizeUrl(p.url) === normalizeUrl(t.url))).map((t) => ({ ...t }))] };
}
