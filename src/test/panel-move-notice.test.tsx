import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { CommandCenter } from "@/components/command/command-center";
import { defaultConfig, STORAGE_KEY } from "@/lib/dashboard-config";

// Keep these checks on real dashboard state and timing, without embedded sites or charts.
vi.mock("@/components/command/pane", () => ({
  Pane: ({ pane, swapTargets, onSwap }: { pane: { title: string }; swapTargets: { id: string }[]; onSwap: (id: string) => void }) => (
    <button onClick={() => { const target = swapTargets[0]; if (target) onSwap(target.id); }}>Move {pane.title}</button>
  ),
}));
vi.mock("@/components/command/settings-dialog", () => ({ SettingsDialog: () => null }));
vi.mock("react-resizable-panels", () => ({
  Group: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Panel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Separator: () => null,
}));

const move = () => fireEvent.click(screen.getAllByRole("button", { name: /^Move / })[0]!);
const order = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").panes.map((p: { id: string }) => p.id);
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => { localStorage.clear(); localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultConfig())); vi.useFakeTimers(); render(<CommandCenter />); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("Non-blocking panel move notice", () => {
  it("keeps the latest arrangement when the notice expires after 45 seconds", () => {
    move(); const moved = order();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    tick(44_999); expect(screen.getByRole("region", { name: "Panel changes" })).toBeInTheDocument();
    tick(1); expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
    expect(order()).toEqual(moved);
  });
  it("restarts the full countdown after each further move", () => {
    move(); tick(30_000); move(); tick(30_000);
    expect(screen.getByRole("region", { name: "Panel changes" })).toBeInTheDocument();
    tick(15_000); expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
  });
  it("Put it back restores the order from before the first move", () => {
    const original = order(); move(); move(); move();
    expect(order()).not.toEqual(original);
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }));
    expect(order()).toEqual(original);
    expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
  });
  it("Yes keeps the move and dismisses the notice immediately", () => {
    move(); const moved = order();
    fireEvent.click(screen.getByRole("button", { name: "Yes, save changes" }));
    expect(order()).toEqual(moved);
    expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
  });
  it("Custom view keeps the changes for editing and Cancel restores the original order", () => {
    const original = order(); move(); const moved = order();
    fireEvent.click(screen.getByRole("button", { name: "Open Custom view" }));
    expect(order()).toEqual(moved);
    expect(screen.getByRole("region", { name: "Custom view mode" })).toBeInTheDocument();
    move(); expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(order()).toEqual(original);
  });
});
