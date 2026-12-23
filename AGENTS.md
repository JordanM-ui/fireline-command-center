<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Command Center
- All dashboard config lives client-side in localStorage (`src/lib/dashboard-config.ts`, key `occ-dashboard-config-v1`) — no backend; must stay portable to Electron.
- Panel content is a `PaneSource` union (demo | url | empty). In the desktop app a URL pane is a native `WebContentsView` positioned over the pane's box (`src/lib/desktop-bridge.ts` ↔ `electron/preload.cjs` ↔ `electron/main.cjs`), because iframes break cross-site sign-in cookies; in a plain browser it falls back to an iframe in `pane.tsx`.
- Desktop shell is `electron/main.cjs`: it serves the built app over `http://127.0.0.1:<port>` (TanStack Start has no `index.html` for `loadFile`) with a strict CSP on the dashboard page. Panel sites and their pop-ups share the `persist:panels` session, deny-by-default permissions, and no preload; only the dashboard origin may send `panel:*` IPC. Electron is run through `npx`, not a dependency, to keep the web build light.
- Desktop launch and staging share `electron/build-paths.cjs` for complete dist/.output builds with client/public assets; source launches prefer fresh project builds and packaged launches use bundled files, preventing missing-build errors and stale copies.
- Keep an explicit stable `--electron-version` in the packaging command: Electron is not installed locally, so Packager cannot infer its version.
- The Windows setup wizard is electron-builder NSIS (`electron/installer.json`, `electron/make-installer.cjs`) run with `--prepackaged` on the Packager output and `signAndEditExecutable: false`, so Packager stays the single source of the app folder and no code-signing tools are downloaded.
- Anything that ticks every second (the header clock) lives in its own leaf component so panes do not re-render on each tick.
- Changing what a pane shows goes through `presetPatch` / `applyPanePatch` / `normalizeUrl` in `dashboard-config.ts`; the pane's "Change site" picker is the only place panels are assigned (Settings has no panel list, by user decision: arranging is visual).
- Custom view mode is state in `command-center.tsx` that edits the live dashboard and keeps a `before` snapshot for Cancel; moves outside that mode go through `arrange`, which raises the unsaved-changes question.
- Color themes are `[data-theme]` blocks in `src/styles.css` selected by `config.theme`; components use only semantic tokens so every theme stays readable, and a new token must be added to every theme block.
- `electron/installer.nsh` (NSIS `customInit`) asks before replacing an installed copy; keep the prompt there rather than forking electron-builder's installer script.
- Blocked-iframe detection (browser only) is a 12s load timeout plus a manual "Not loading?" toggle, because browsers don't expose X-Frame-Options failures; the desktop app reports real load failures from the view.
- Native views paint above the page, so they are hidden while any Radix dialog/popover is open or a panel is being dragged (`hideAll`), and a view is hidden in a layout-effect cleanup so a moving pane is re-shown by its new mount.
- Every pane change goes through `applyPanePatch` (a new source clears `lastUrl`); reordering uses `movePane`, adding uses `addPane`, so drag-and-drop, Settings and the pane menu agree.
- Pane header controls collapse by container width (`@container`), not viewport width, since panes vary in size.

- Installation IPC is dashboard-main-frame-only; uninstall launches only the fixed NSIS uninstaller beside the running executable after native confirmation, so a panel site cannot choose or launch arbitrary programs.
