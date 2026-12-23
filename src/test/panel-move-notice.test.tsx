import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { CommandCenter } from "@/components/command/command-center";
import { captureView, defaultConfig, STORAGE_KEY, type DashboardConfig, type CustomView } from "@/lib/dashboard-config";

// Keep these checks on real dashboard state and timing, without embedded sites or charts.
vi.mock("@/components/command/pane", () => ({
  Pane: ({ pane, swapTargets, onSwap }: { pane: { title: string }; swapTargets: { id: string }[]; onSwap: (id: string) => void }) => (
    <button onClick={() => { const target = swapTargets[0]; if (target) onSwap(target.id); }}>Move {pane.title}</button>
  ),
}));
vi.mock("@/components/command/settings-dialog", () => ({ SettingsDialog: ({ config, onUseView }: { config: DashboardConfig; onUseView: (view: CustomView) => void }) => <button onClick={() => onUseView(captureView(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as DashboardConfig, "Saved setup"))}>Use test view</button> }));
vi.mock("react-resizable-panels", () => ({
  Group: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Panel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Separator: () => null,
}));

const move = () => fireEvent.click(screen.getAllByRole("button", { name: /^Move / })[0]!);
const savedOrder = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").panes.map((p: { id: string }) => p.id);
const order = () => screen.getAllByRole("button", { name: /^Move / }).map((button) => button.textContent);
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => { localStorage.clear(); localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultConfig())); vi.useFakeTimers(); render(<CommandCenter />); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("Non-blocking panel move notice", () => {
  it("hides the reminder after 45 seconds without undoing or saving moves", () => {
    const original = order(), saved = savedOrder(); move();
    expect(order()).not.toEqual(original);
    expect(savedOrder()).toEqual(saved);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    tick(44_999); expect(screen.getByRole("region", { name: "Panel changes" })).toBeInTheDocument();
    const moved = order();
    tick(1); expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
    expect(order()).toEqual(moved);
    expect(savedOrder()).toEqual(saved);
  });
  it("restarts the full countdown after each further move", () => {
    const original = order(); move(); tick(30_000); move(); move(); tick(30_000);
    expect(order()).not.toEqual(original);
    expect(screen.getByRole("region", { name: "Panel changes" })).toBeInTheDocument();
    const moved = order();
    tick(15_000); expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
    expect(order()).toEqual(moved);
  });
  it("reloading before confirmation restores the saved positions", () => {
    const original = order(); move(); tick(45_000);
    expect(order()).not.toEqual(original);
    cleanup(); render(<CommandCenter />);
    expect(order()).toEqual(original);
  });
  it("switching layout discards pending moves even after the reminder disappears", () => {
    const original = order(), saved = savedOrder(); move(); tick(45_000);
    expect(order()).not.toEqual(original);
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    expect(savedOrder()).toEqual(saved);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").layout).toBe("columns");
    tick(45_000);
    expect(order()).toEqual(original);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").layout).toBe("columns");
  });
  it("switching views from Settings clears pending moves and saves only the selected view", () => {
    const original = order(), saved = savedOrder(); move(); tick(45_000);
    fireEvent.click(screen.getByRole("button", { name: "Use test view" }));
    expect(order()).toEqual(original);
    expect(savedOrder()).toEqual(saved);
    move(); fireEvent.click(screen.getByRole("button", { name: "Yes, save changes" }));
    expect(savedOrder()).not.toEqual(saved);
  });
  it("Put it back restores the order from before the first move", () => {
    const original = order(); move(); move(); move();
    expect(order()).not.toEqual(original);
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }));
    expect(order()).toEqual(original);
    expect(screen.queryByRole("region", { name: "Panel changes" })).not.toBeInTheDocument();
  });
  it("Yes keeps the move and dismisses the notice immediately", () => {
    const saved = savedOrder(); move(); const moved = order();
    expect(savedOrder()).toEqual(saved);
    fireEvent.click(screen.getByRole("button", { name: "Yes, save changes" }));
    expect(savedOrder()).not.toEqual(saved);
    tick(45_000);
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
