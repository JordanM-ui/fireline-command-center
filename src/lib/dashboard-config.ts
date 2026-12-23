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
  cropOn: boolean;
  cropPx: number;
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
  cropPx: number;
}

export interface DashboardConfig {
  version: 1;
  deptTitle: string;
  layout: LayoutId;
  panes: PaneConfig[];
  presets: AppPreset[];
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
    cropOn: false,
    cropPx: 48,
    collapsed: false,
    lastUrl: "",
    ...partial,
  };
}

// Starter bookmarks only; YOUR-AGENCY links must be replaced before use.
export const TEMPLATE_PRESETS: AppPreset[] = [
  { id: "tpl-imagetrend", name: "ImageTrend Elite", url: "https://YOUR-AGENCY.imagetrendelite.com/Elite/", zoom: 100, refreshSec: 300, cropPx: 56 },
  { id: "tpl-tyler", name: "Tyler Technologies Web CAD", url: "https://YOUR-AGENCY.tylertech.cloud/CAD/", zoom: 100, refreshSec: 60, cropPx: 48 },
  { id: "tpl-telestaff", name: "UKG TeleStaff", url: "https://YOUR-AGENCY.telestaff.net/", zoom: 100, refreshSec: 300, cropPx: 52 },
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
    presets: Array.isArray(c.presets) ? c.presets : base.presets,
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
  return { title: p.name, source: { kind: "url", url: normalizeUrl(p.url) }, zoom: p.zoom, refreshSec: p.refreshSec, cropPx: p.cropPx, cropOn: p.cropPx > 0, lastUrl: "" };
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
