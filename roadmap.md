# Current work
- [x] Recognize complete desktop builds in dist or .output, including client/public assets; verify startup and packaging copy.
- [x] Add Windows double-click launch and package scripts with clear failure messages.
- [x] Update instructions and run regression checks.
- [ ] Verify Windows double-click launch and packaged .exe on the user's Windows computer (unavailable in this sandbox).
- [x] Windows setup wizard (install folder choice, Desktop/Start menu shortcuts, uninstaller) via make-installer.bat.
- [x] Reduce idle resource use (clock no longer redraws every panel each second).
- [ ] Run make-installer.bat on the user's Windows PC and confirm install, shortcuts and uninstall (final installer step cannot run in this sandbox).
- [x] 1.1 (DEV branch): labeled larger top bar, drag-and-drop panels, merged Settings with panel list, red Load demo view, plain wording.
- [x] 1.1 desktop: every site panel is a native browser view (fixes sign-in loops for any site), remembers last page, blocks camera/mic/notifications, strict page rules for the dashboard.
- [ ] Confirm PowerDMS sign-in inside a panel on the user's Windows PC with the 1.1 installer (needs the agency account).

- [x] Remove crop everywhere, simplify panel emptying and reset, clarify example-site feedback.
- [x] Named custom views with top-bar editor, Settings tabs, safe single-view sharing and full backups.
- [x] Clean obsolete code, add maintenance comments, and verify new behavior with tests and browser checks.

- [x] Add a confirmed uninstall button for the running Windows installation; keep settings and explain unsupported copies.
- [ ] Confirm the new in-app uninstall button opens the current copy’s wizard on the user’s Windows PC (not available in this sandbox).

- [x] Custom view mode on the dashboard itself (no Settings editor), "Change site" button, unsaved-move prompt (Yes keeps the move).
- [x] Settings: Themes & colors tab (dark blue, light, light blue) with the shift schedule beside it, Saved sites moved to Custom views, "Your panels" removed.
- [x] Top bar groups spaced apart; setup wizard asks before replacing an older installed copy.
- [x] Remove unused code, update tests, README and notes; verify in the browser.
- [ ] Run make-installer.bat on Windows and confirm the wizard asks before replacing an older copy (cannot be built or run in this sandbox).

- [x] Replace blocking move prompt with a small bottom notice; restart 45 seconds after each move, hide only the reminder on timeout, and verify save/undo/Custom view actions.

- [x] Correct contradictory move notice: save only on Yes, retain unanswered moves on screen until leaving or switching views, and prevent pending moves from surviving reloads.

- [x] Simplify the reminder to the requested sentence; timeout hides only the notice, while leaving or switching views restores unsaved positions.
