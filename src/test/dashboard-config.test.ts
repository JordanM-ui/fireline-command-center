import { describe, expect, it } from "vitest";

import { addPane, applyView, captureView, importView, parseConfig, parseView, restoreExampleSites, applyPanePatch, assignPreset, defaultConfig, movePane, normalizeUrl } from "@/lib/dashboard-config";

describe("normalizeUrl", () => {
  it("pulls the address out of a pasted iframe embed snippet", () => {
    const snippet = '<iframe width="650" height="450" src="https://embed.windy.com/embed.html?type=map&amp;zoom=6" frameborder="0"></iframe>';
    expect(normalizeUrl(snippet)).toBe("https://embed.windy.com/embed.html?type=map&zoom=6");
  });

  it("adds https to a bare address and http to a local one", () => {
    expect(normalizeUrl(" example.com/cad ")).toBe("https://example.com/cad");
    expect(normalizeUrl("192.168.1.20:8080/roster")).toBe("http://192.168.1.20:8080/roster");
    expect(normalizeUrl("https://example.com")).toBe("https://example.com");
  });
});

describe("assignPreset", () => {
  const base = () => ({ ...defaultConfig(), presets: [{ id: "w", name: "Windy", url: "https://embed.windy.com/embed.html", zoom: 90, refreshSec: 60 }] });

  it("shows a saved application in the chosen panel with its saved settings", () => {
    const c = base();
    const target = c.panes[1]!;
    const next = assignPreset(c, "w", target.id);
    expect(next.panes[1]).toMatchObject({ id: target.id, title: "Windy", source: { kind: "url", url: "https://embed.windy.com/embed.html" }, zoom: 90, refreshSec: 60 });
    expect(next.panes[0]).toEqual(c.panes[0]);
    expect(next.layout).toBe("command");
  });

  it("adds a new panel and switches to a layout where it is visible", () => {
    const three = { ...base(), panes: base().panes.slice(0, 3) };
    const fourth = assignPreset(three, "w", "new");
    expect(fourth.panes).toHaveLength(4);
    expect(fourth.layout).toBe("quad");

    const fifth = assignPreset(base(), "w", "new");
    expect(fifth.panes).toHaveLength(5);
    expect(fifth.layout).toBe("focus");
    expect(fifth.focusIndex).toBe(4);
  });
});

describe("arranging panels", () => {
  it("dragging a panel drops it in the new place and the ones in between shift over", () => {
    const c = defaultConfig();
    const [a, b, d, e] = c.panes.map((p) => p.id);
    expect(movePane(c, 0, 2).panes.map((p) => p.id)).toEqual([b, d, a, e]);
    expect(movePane(c, 2, 0).panes.map((p) => p.id)).toEqual([d, a, b, e]);
    expect(movePane(c, 1, 1)).toBe(c);
  });

  it("a newly added panel is put where it can be seen", () => {
    const three = { ...defaultConfig(), panes: defaultConfig().panes.slice(0, 3) };
    const four = addPane(three);
    expect(four.panes).toHaveLength(4);
    expect(four.layout).toBe("quad");
    const five = addPane(four);
    expect(five.layout).toBe("focus");
    expect(five.focusIndex).toBe(4);
  });
});

describe("remembering the last page", () => {
  const pane = { ...defaultConfig().panes[0]!, source: { kind: "url" as const, url: "https://a.example/" }, lastUrl: "https://a.example/reports" };

  it("keeps the last page when other settings change", () => {
    expect(applyPanePatch(pane, { zoom: 110 }).lastUrl).toBe("https://a.example/reports");
  });

  it("forgets the last page when the panel is given something else to show", () => {
    expect(applyPanePatch(pane, { source: { kind: "url", url: "https://b.example/" } }).lastUrl).toBe("");
    const c = { ...defaultConfig(), panes: [pane], presets: [{ id: "w", name: "Windy", url: "https://embed.windy.com/", zoom: 100, refreshSec: 0 }] };
    expect(assignPreset(c, "w", pane.id).panes[0]?.lastUrl).toBe("");
  });
});


describe("custom views and sharing", () => {
  const setup = () => ({ ...defaultConfig(), deptTitle: "My department", layout: "columns" as const, sizes: { cols: { p0: 40, p1: 30, p2: 30 } }, panes: [{ ...defaultConfig().panes[0]!, source: { kind: "url" as const, url: "https://a.example/reports" }, lastUrl: "https://a.example/sign-in?temporary=1" }], presets: [{ id: "a", name: "Reports", url: "https://a.example/reports", zoom: 100, refreshSec: 0 }, { id: "b", name: "Unrelated", url: "https://b.example", zoom: 100, refreshSec: 0 }] });
  it("saves the whole arrangement and its starting URLs, not last-visited session links or unrelated sites", () => {
    const c = setup(); const view = captureView(c, " Morning reports ");
    expect(view.name).toBe("Morning reports"); expect(view.layout).toBe("columns"); expect(view.sizes).toEqual(c.sizes);
    expect(view.panes[0]?.source).toEqual({ kind: "url", url: "https://a.example/reports" });
    expect(view.panes[0]?.lastUrl).toBe(""); expect(view.presets.map((p) => p.id)).toEqual(["a"]);
    expect(view).not.toHaveProperty("shift"); expect(view).not.toHaveProperty("deptTitle");
    view.sizes["cols"]!["p0"] = 20; expect(c.sizes.cols.p0).toBe(40);
  });
  it("switches all panels together while preserving the library and personal settings", () => {
    const view = captureView(setup(), "Reports"); const c = { ...defaultConfig(), views: [view] };
    const next = applyView(c, view);
    expect(next.panes).toEqual(view.panes); expect(next.layout).toBe("columns"); expect(next.sizes).toEqual(view.sizes);
    expect(next.views).toEqual([view]); expect(next.deptTitle).toBe(c.deptTitle); expect(next.shift).toEqual(c.shift);
    expect(next.presets.some((p) => p.url === "https://a.example/reports")).toBe(true);
  });
  it("imports only one view without replacing current panels, sites, settings or other views", () => {
    const view = captureView(setup(), "Reports"); const c = { ...defaultConfig(), views: [view] };
    const next = importView(c, { format: "command-center-view-v1", view })!;
    expect(next.views).toHaveLength(2); expect(next.views[1]?.id).not.toBe(view.id); expect(next.views[1]?.panes[0]?.id).not.toBe(view.panes[0]?.id);
    expect(next.panes).toBe(c.panes); expect(next.presets).toBe(c.presets); expect(next.shift).toBe(c.shift);
    expect(importView(c, c)).toBeNull();
  });
  it("rejects invalid files and duplicate panel IDs", () => {
    const view = captureView(setup(), "Reports");
    expect(parseView({ ...view, panes: [{ ...view.panes[0], source: { kind: "url", url: "javascript:alert(1)" } }] })).toBeNull();
    expect(parseView({ ...view, panes: [view.panes[0], view.panes[0]] })).toBeNull();
    expect(importView(defaultConfig(), { format: "command-center-view-v1", view: {} })).toBeNull();
  });
  it("full backups restore all views and settings; older setups work without a view library", () => {
    const c = { ...setup(), views: [captureView(setup(), "Reports"), captureView(defaultConfig(), "Demo")] };
    expect(parseConfig(JSON.parse(JSON.stringify(c)))).toEqual(c);
    const { views: _views, ...legacy } = c; expect(parseConfig(legacy)?.views).toEqual([]);
  });
  it("emptying a panel keeps its slot and forgets the last page", () => {
    const pane = setup().panes[0]!; const empty = applyPanePatch(pane, { source: { kind: "empty" } });
    expect(empty.id).toBe(pane.id); expect(empty.source.kind).toBe("empty"); expect(empty.lastUrl).toBe("");
  });
  it("reset returns to the starting demo baseline with no custom views", () => {
    const reset = defaultConfig(); expect(reset.layout).toBe("command"); expect(reset.panes[0]?.source).toEqual({ kind: "demo", module: "cad" });
    expect(reset.views).toEqual([]); expect(reset.presets.map((p) => p.id)).toEqual(["tpl-imagetrend", "tpl-tyler", "tpl-telestaff"]); expect(reset.sizes).toEqual({});
  });
  it("restores missing example sites without duplicating or changing existing sites", () => {
    const c = defaultConfig(); expect(restoreExampleSites(c).presets).toEqual(c.presets);
    const removed = { ...c, presets: c.presets.slice(1) }; expect(restoreExampleSites(removed).presets).toHaveLength(3);
    expect(restoreExampleSites(removed).presets.slice(0, 2)).toEqual(removed.presets);
  });
  it("drops retired options from legacy panels and saved sites", () => {
    const c = defaultConfig(); const restored = parseConfig({ ...c, panes: c.panes.map((p) => ({ ...p, cropOn: true, cropPx: 80 })), presets: c.presets.map((p) => ({ ...p, cropPx: 80 })) })!;
    expect(restored.panes[0]).not.toHaveProperty("cropOn"); expect(restored.panes[0]).not.toHaveProperty("cropPx"); expect(restored.presets[0]).not.toHaveProperty("cropPx");
  });
});
