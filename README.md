# Fireline Command Center

Build a customizable, real-time Operations Command Center Dashboard designed for Fire/EMS administrative chiefs and command staff to monitor multiple external web applications in a single unified screen.

### Core Concept & Architecture
Since the user needs to configure which external services are displayed without hardcoding credentials, build a modular, user-configurable multi-pane workspace ("Mission Control" aesthetic) where any URL or built-in demo module can be assigned to any grid panel. 

### Visual Design & Theme
- **Theme:** Sleek, high-contrast "Tactical Dark Mode" (deep slate/charcoal backgrounds `#0B0F19`, `#111827`, crisp borders `#1F2937`, subtle amber/red/emerald status indicators) optimized for 24/7 wall-mounted command monitors and widescreen displays.
- **Top Command Bar (Compact, 48px height):**
  - Left: Customizable Department Title/Logo (editable inline) + Live System Status badge.
  - Center: Real-time 24-hour tactical clock (HH:MM:SS) + Zulu/UTC time + Active Shift indicator (e.g., "A-Shift").
  - Right: Layout Switcher buttons, "Edit Layout / Add Panel" toggle, "Kiosk Fullscreen" button (hides top bar on hover), and a "Settings / URL Manager" modal button.

### Dynamic Grid & Layout Management
- Provide preset grid layouts that users can switch between with one click:
  1. **3-Pane Command Split** (1 large primary pane on the left at 50% width, 2 stacked panes on the right at 50% width)
  2. **2x2 Quad Grid** (4 equal panels)
  3. **3-Column Equal Split** (3 vertical columns)
  4. **Focus Mode** (1 main expanded pane with compact selector tabs for the others)
- Allow users to **resize panes** using draggable splitters/handles and **swap/reorder panels** easily.
- Persist all user layouts, custom URLs, panel titles, and zoom settings in `localStorage` with an option to Export/Import configuration as a JSON file.

### Individual Panel Features (Every Pane Must Include)
1. **Collapsible Mini-Header (32px):**
   - Custom Panel Title (e.g., "Active CAD Dispatch", "UKG TeleStaff Roster", "ImageTrend Analytics") + Colored status dot.
   - Quick Controls: Manual Refresh button, Auto-Refresh timer dropdown (Off, 30s, 1m, 5m), Zoom/Scale slider (75%–125%), "Crop Top Header" offset toggle (slides the iframe/view up by 40–60px to hide redundant external site navbars), and a Settings gear icon.
2. **Flexible Content Loader:**
   - Users can paste **any custom URL** to load inside the panel.
   - **Smart Fallback / Sandbox Handling:** Because standard browsers block `<iframe>` embedding for enterprise apps that send `X-Frame-Options` headers (like ImageTrend, Tyler CAD, or UKG TeleStaff), include a clean fallback state if a URL fails to load or is blocked by browser CORS/frame headers. This fallback should explain that browser frame security blocked direct web preview and offer a "Launch in Borderless Popup Window" button. Design panes so they can later be swapped for Electron webviews.

### Pre-Loaded Demo Mode (For Immediate Testing Without Department Credentials)
Include a one-click **"Load Fire/EMS Demo Presets"** option so anyone testing the app without department logins immediately sees a realistic, live-updating dashboard across the 3 default panes:
1. **Pane 1 (CAD Dispatch Feed Simulation):** Live simulated incident table showing Incident #, Call Type (e.g., "Structure Fire", "ALS Medical", "MVA w/ Entrapment"), Address, Responding Units (E-1, L-2, M-4), and Elapsed Timer ticking in real time.
2. **Pane 2 (Staffing & Roster Monitor Simulation):** Live shift roster board showing Station assignments, On-Duty Personnel, Apparatus Status (In Service, En Route, Out of Service), and a Minimum Staffing compliance badge.
3. **Pane 3 (EMS & Incident Analytics Simulation):** Clean visual metrics showing 24-hour call volume, average response times, and unit utilization charts.

### Settings & URL Manager Modal
- Allow users to add, edit, or delete saved application presets (Name, URL, Default Zoom, Auto-Refresh interval, Top-Crop pixel offset).
- Include pre-populated placeholder templates for **ImageTrend**, **Tyler Technologies Web CAD**, and **UKG TeleStaff** where the user simply pastes their organization's specific login URL.

The plan is to just use this app with apps that won't block embedding or block X-Frames or iframes. I'm eventually planning to then export and use this with something like Electron.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/99f2c474-b493-44fb-98b8-43b7fc6f6795).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
