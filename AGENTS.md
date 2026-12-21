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
- Panel content is a `PaneSource` union (demo | url | empty); URL panes render an iframe in `src/components/command/pane.tsx`.
- Desktop shell is `electron/main.cjs`: it serves the built app over `http://127.0.0.1:<port>` (TanStack Start has no `index.html` for `loadFile`) and strips only `X-Frame-Options` and CSP `frame-ancestors` from sub-frame responses, so panes stay plain iframes. Electron is run through `npx`, not a dependency, to keep the web build light.
- Desktop launch and staging share `electron/build-paths.cjs` for complete dist/.output builds with client/public assets; source launches prefer fresh project builds and packaged launches use bundled files, preventing missing-build errors and stale copies.
- Keep an explicit stable `--electron-version` in the packaging command: Electron is not installed locally, so Packager cannot infer its version.
- The Windows setup wizard is electron-builder NSIS (`electron/installer.json`, `electron/make-installer.cjs`) run with `--prepackaged` on the Packager output and `signAndEditExecutable: false`, so Packager stays the single source of the app folder and no code-signing tools are downloaded.
- Anything that ticks every second (the header clock) lives in its own leaf component so panes do not re-render on each tick.
- Changing what a pane shows goes through `presetPatch` / `assignPreset` / `normalizeUrl` in `dashboard-config.ts` so the panel picker and the Settings dialog behave the same.
- Blocked-iframe detection is a 12s load timeout plus a manual "Not loading?" toggle, because browsers don't expose X-Frame-Options failures.
