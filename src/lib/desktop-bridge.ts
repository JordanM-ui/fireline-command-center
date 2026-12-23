// The link between the dashboard page and the desktop app (electron/preload.cjs + main.cjs).
// In the desktop app each website panel is a real, separate browser view laid over the panel's
// box, so sign-ins and "do not embed" sites work. In a normal web browser this bridge does not
// exist and panels fall back to an ordinary embedded frame.
export interface PanelViewState {
  /** The panel's start address. Changing it makes the view go there. */
  url: string;
  /** Page to reopen when the view is first created ("" = start address). */
  resumeUrl: string;
  bounds: { x: number; y: number; width: number; height: number };
  zoom: number;
  visible: boolean;
}

export interface PanelViewEvent {
  id: string;
  loading?: boolean;
  url?: string;
  canGoBack?: boolean;
  error?: string;
}

export interface UninstallInfo {
  available: boolean;
  version: string;
  reason: string;
}

export interface DesktopBridge {
  /** Opens only this installed copy's wizard, after native confirmation. */
  uninstallInfo(): Promise<UninstallInfo>;
  uninstall(): Promise<{ status: "started" | "cancelled" | "unavailable" | "error"; message: string }>;
  sync(id: string, state: PanelViewState): void;
  hide(id: string): void;
  command(id: string, name: "reload" | "back" | "home" | "status"): void;
  /** Closes every site view whose panel is not in this list. */
  keep(ids: string[]): void;
  /** Site views sit on top of the page, so they are hidden while a menu or window is open. */
  hideAll(hidden: boolean): void;
  onEvent(listener: (event: PanelViewEvent) => void): () => void;
}

declare global {
  interface Window {
    commandCenterDesktop?: DesktopBridge;
  }
}

export function getDesktop(): DesktopBridge | undefined {
  return typeof window === "undefined" ? undefined : window.commandCenterDesktop;
}
