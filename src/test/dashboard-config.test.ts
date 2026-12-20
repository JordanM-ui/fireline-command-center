import { describe, expect, it } from "vitest";

import { assignPreset, defaultConfig, normalizeUrl } from "@/lib/dashboard-config";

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
  const base = () => ({ ...defaultConfig(), presets: [{ id: "w", name: "Windy", url: "https://embed.windy.com/embed.html", zoom: 90, refreshSec: 60, cropPx: 0 }] });

  it("shows a saved application in the chosen panel with its saved settings", () => {
    const c = base();
    const target = c.panes[1]!;
    const next = assignPreset(c, "w", target.id);
    expect(next.panes[1]).toMatchObject({ id: target.id, title: "Windy", source: { kind: "url", url: "https://embed.windy.com/embed.html" }, zoom: 90, refreshSec: 60, cropOn: false });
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
