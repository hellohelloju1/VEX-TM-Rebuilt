# Tournament Manager — Tauri / Rust proof of concept

For Windows builds and the supplied Windows drivers, see [WINDOWS.md](WINDOWS.md).

The desktop GUI uses **Tauri 2** with a local HTML/CSS/JavaScript interface. Scoring, scheduling, rankings, brackets, passwords, SQLite storage, and V5 hardware control remain in Rust. New tournaments use **2026/2027 VEX IQ Level Up** and **VEX V5 Override**, decoded from the supplied `.tmg2` definitions (Level Up v1 and Override v2). The 2025/2026 rules remain embedded for existing tournament files.


## One-click macOS rebuild

Double-click **Rebuild Tournament Manager.command** in this source folder, or the matching launcher beside the `tournament-manager-rs` folder in `outputs`. It detects this workspace's isolated Rust toolchain and cache automatically, checks JavaScript syntax when Node is available, builds and verifies a staged app, then publishes the app and ZIP and opens the output folder.

In this workspace, output goes to `outputs`. Elsewhere it defaults to this project's `dist` directory and uses the standard Rust installation. Build logs are saved under `dist/build-*.log`. On a new Mac, install Rust and Xcode Command Line Tools first; the launcher reports missing prerequisites.

For terminal use, pass `--no-open` to skip Finder, or `--check` to check prerequisites without building. `TMRS_PACKAGE_DIR` can set a different output folder. The launcher prevents overlapping builds and keeps the previous app until a new build has passed verification. It requires at least 1 GiB of free space and checks executable permissions, Mach-O headers, and architecture before publishing, including when Cargo reports success after a stripping warning.

## Run

Open the packaged `Tournament Manager Rust.app`. The Apple Silicon app uses macOS system WebKit; Node, Python, REA, and a Rust toolchain are not required to run it. Try either demo on the welcome screen for a fictional 24-team tournament, or choose **Create a new tournament**.

The 12-step walkthrough starts with competition type, tournament preset, event name/network password, game, teams, finals setup, fields, skills, displays, schedule, match creation, and awards. Creating a tournament first prompts for a new `.tmrs` file, then opens setup. Completing setup saves into that file. Existing `.tmrs` files remain compatible. Local reopening does not request the network password; optional Protect Options gates setup access.

## Scheduling

**Schedule setup** now presents an event-day plan rather than a dense configuration form:

- **Build a day plan** creates practice and qualification blocks from target matches per team.
- Add, edit, duplicate, or remove dated blocks; gaps represent lunch and other breaks.
- Set cycle time in minutes and seconds. It includes the match, reset, and changeover.
- **Fit duration** reserves enough cycles for complete rounds.
- Capacity summaries show separate practice and qualification counts and approximate appearances per team.
- **Preview team appearances** runs the Rust scheduler and reports actual counted matches, excluding surrogates.
- Validation rejects invalid dates, overlaps, unsupported match types, and blocks shorter than one cycle. Warnings flag short reset times and uneven counted appearances.
- Generate practice and qualification matches separately, with confirmation before replacement and a schedule preview.

Capacity currently assumes configured fields run simultaneously. For a field set that alternates matches, configure one scheduling field. Multi-field rounding can introduce additional capacity; inspect the actual appearance preview. Changing game, roster, fields, or blocks clears generated draft matches so they can be recreated. Changes apply only when the walkthrough finishes.

## Tournament operations

The GUI includes team CSV/original-TM imports, check-in and inspection, match/skills score controls from recovered rules, validation, qualification rankings, strictly **2v2 V5 eliminations**, IQ Teamwork finals, awards, audience announcements, sponsor images, data exports, and printable schedules by time or by team. Browser reports use their **Print schedule** button or ⌘P.

Pit, field, and audience displays open as separate Tauri windows. Configure fullscreen and assigned fields in setup. Pit rankings use the reference split layout: white/gray rankings and interleaved sponsor logos scroll infinitely on the left; six upcoming match cards appear on the right. Read-only remote displays can be started explicitly from **Setup**, on port 8790. The server root opens an HTML password sign-in and a chooser for all configured pit, field and audience displays. Selecting one requests browser fullscreen; the display toolbar changes displays or re-enters fullscreen. Root displays and /TM use the same expiring session login. This is a local-network HTTP prototype, not the original TM RPC protocol or a public Internet service.

## Official VEX TM display connections

Choose **Connect to a remote tournament → Official VEX TM** from the welcome screen or Setup. Enter the host's IP address/hostname (default port **3922**) and tournament password, connect, then select a configured **pit display** or **field**. Fullscreen is optional. Repeat to open another display; close a display window to disconnect.

The Rust app connects directly. **No official TM installation, Python, Rosetta, or display helper is needed on the client.** The host computer continues running official TM. The client implements the recovered v2 TLS/authentication protocol with a fixed server certificate identity, bounded protobuf/frame decoding, notice acknowledgements and session reconnection. Tournament passwords are kept only in memory and cleared when the connection closes. No official-server write, match-control, score-entry or backup command is exposed. Existing local tournaments and the Rust-to-Rust connection remain unchanged.

Pit screens render rankings, skills scores, sponsors and upcoming matches; supported host screen selections include logo, schedule, inspection, alliances and brackets. Field screens show assigned teams/names, scheduled start and received timer updates. Timers follow the server's timestamped segments, including pre-start countdowns; if no timer notice has been received, the display shows an em dash and “Awaiting timer” rather than guessing. Disconnection freezes the last data and shows a visible status banner. Connections remain active when a display closes; the main window returns to the display chooser without requesting the password again. Use Disconnect to end the session. Network outages retry indefinitely with a bounded backoff; authentication/certificate failures and a changed server tournament identity require a new connection. Reconnection preserves the session notice cursor. Official saved/final state 4 maps to final result cards; pending submission state 5 stays pending. Known bundled game rules provide recent result totals; unsupported game totals are omitted.

Verified against an isolated official **v2025_26.2.2** server and independent TLS fixtures. Other official versions and a two-computer LAN event remain unverified. Windows compilation remains paused.

## V5 hardware

Use **Setup → Field hardware** to discover and connect a V5 controller. The app bundles the supplied original `v5field-darwin-amd64.so` in Resources and loads it through the packaged Intel helper. Rosetta is required on Apple Silicon. The packaged app no longer requires the original TM installation for this driver.

A Rust worker runs field timing and controller heartbeats independently of the webview. Start, pause, resume/driver, abort, reset, and shutdown drive the original control interface; the helper disables after two seconds without a heartbeat. Controllers are never opened or enabled automatically. Actual driver discovery reported zero devices. Fake-driver command and watchdog tests pass; physical controller/robot behavior remains unverified. Classic Cortex, hardware-button callbacks, official-server operator RPC interoperability, RobotEvents uploads, leagues/multiple divisions, complete original database conversion, and advanced media/reports are not implemented.

## Build and test

Install Rust and macOS developer tools, then:

```sh
cargo build --locked --bin tournament-manager-rs
cargo run --locked --bin tournament-manager-rs
cargo test --locked --no-default-features --tests
npm ci
npm test
```

The GUI is plain local web assets: no npm build step is required. npm dependencies are used only for frontend tests. See `tools/package-macos.sh` for packaging and the Intel V5 helper. Source runs can set `TMRS_V5_HELPER` to a compiled helper's absolute path. The CLI remains available with `cargo run --no-default-features --bin tmrs -- games`.

Tests cover 400 scoring/constraint comparisons with the recovered Python sources, scheduling, appearances, date/block validation, password behavior, persistence, brackets, reports, and an automated frontend walkthrough with a mocked native bridge. That walkthrough tests DOM behavior, not physical hardware. The previous egui GUI is retained only in `legacy/`, behind `--no-default-features --features legacy-egui --bin tmrs-egui-legacy`; it is not the default GUI.

Architecture follows Tauri’s documented [Rust command interface](https://v2.tauri.app/develop/calling-rust/) and [window capabilities](https://v2.tauri.app/security/capabilities/). Display windows can only request read-only snapshots; they cannot run operator commands. Password hashes are removed from UI snapshots and JSON exports.

Recovered game definitions and reference scoring source retain their original ownership. This independently labeled proof of concept has no original-vendor affiliation. Original-analysis evidence and remaining reconstruction limits are in `analysis/`.


## Readex Pro, field control, and display editing (0.3.0)

The existing software font is bundled locally under `frontend/fonts/`, including its license; it is preserved unchanged. It applies to operator screens, the field-control popout, local/remote displays, and printable reports. No external font request is needed.

Match selection now opens scoring only. Use **Queue to field control** on a match, then **Load next match** in the separate **Match Field Set #1** window. Queueing/loading never starts a match. Start, pause, resume/driver, end early/disable, reset, field choice, autonomous bonus, saved result information, and audience screen selection live in this window. A running or paused match cannot be replaced. Audience modes include None, Logo, Up Next, In-Match, Saved Match Results, Schedule, Rankings, Skills Rankings, Alliance Selection, Elim Bracket, Award Slides, and Inspection. Field control currently manages one active match/field set at a time.

In **Displays → Edit displays & logos**, add/remove/name displays, change their type, field, screen and fullscreen setting; add, replace, rename, reorder, or remove sponsor logos. Apply changes updates open display windows. This does not recreate matches or reopen tournament creation. Applied changes save automatically. Protected options still require the network password.

**Setup → Field hardware → USB diagnostics** shows macOS USB visibility separately from the original driver's controller count. **Rescan** refreshes the count without recreating the driver process. Detection still requires macOS to enumerate the V5 Brain; a hub or drive appearing in USB inventory does not establish a Brain connection. No real controller was opened or enabled during this update's validation.

The operator UI now uses compact 15 px body text, smaller controls, tighter tables/cards, a narrower wizard sidebar, and reduced headers. The main window defaults to 1240×860 and field control to 1000×720. Radio sizing and grid minimum widths are explicit to prevent clipped text and horizontal overflow. Public pit/field/audience typography remains designed for distant viewing.

Audience list screens now show every row in a continuously repeating scroll with fixed table headings. This applies to rankings, skills rankings, schedule, inspection, alliance selection, and elimination bracket screens. Match timers and scoreboards remain stationary; award slides continue rotating.

## Browser match control

Start **Setup → Start event server**, then visit **http://localhost:8790/TM**. Enter the tournament network password on the HTML sign-in page. No username is required. Both displays and `/TM` require authentication, including on localhost. On another computer, replace localhost with the server computer's IP address.

The browser operator can select matches for score entry, save drafts, submit validated scores, queue matches, and open a field-control popout for loading/starting/pausing/resuming/ending/resetting matches and changing audience screens. It shares the desktop tournament and original Rust validation. Setup, file dialogs, hardware configuration, and arbitrary native commands are excluded from the browser API. Protected operator requests use same-origin JSON POSTs; read-only displays remain available separately.

Browser match control now has phone layouts with stacked panels, 44–46 px touch targets, 16 px form fields, responsive score inputs, and same-tab field control with a back link. Password sign-in uses a random eight-hour HttpOnly, SameSite=Strict session cookie. Sign out revokes it; changing the tournament password invalidates existing sessions. The /TM interface no longer uses the browser Basic-auth dialog.

Field displays omit their display-name heading, and native field windows use the assigned field name. Pressing Start now begins a three-second pre-start countdown; match time and hardware enable begin only afterward. Abort cancels the countdown. Original TM Start/Pause/Stop/Abort sounds and season-specific driver warnings play on the server Mac; toggle them with Play match sounds on server in field control. Sound files are bundled in the macOS app.

## Supplied 2026/2027 definitions

Scoring, scoring constraints, control ranges and choices, rankings, match timing and warning sounds come from the supplied game files. The app runs the compiled rule IR in Rust; Python and protobuf are used only in developer extraction and comparison tools. Game-source versions are preserved; support does not establish that these files match later published rule updates.

`analysis/GAMES-2026.md` records input hashes, decoded behavior, checks and limits. `tools/decode-game-definitions.py` decodes `.tmg2` data with the recovered protobuf descriptor without executing embedded code. `tools/export-game-rules.py` compiles decoded JSON into rule IR. `tools/generate-fixtures.py` executes the retained reference rules only for developer parity tests.

## Override field scoring

The scoring screen includes the supplied quadrant diagram with selectable Red 1 (left), Red 2 (bottom), Blue 1 (right), Blue 2 (top) and Center regions. Select a region to edit its pins and toggle ownership. The same layout supports skills and the mobile /TM scoring page. Field reference expands the second supplied diagram. Switching regions preserves current inputs.

Audience and field displays show a server-clock-based **Scheduled start in: mm:ss** countdown for the loaded match before it starts. Overdue starts show 00:00; unscheduled matches show no countdown.

## Ranking displays

Qualification and skills ranking screens use the same pit split layout on both pit and audience displays, with infinite team/sponsor scrolling and upcoming matches. On the Displays page, choose Qualification rankings or Skills rankings for each pit display; the selection saves and updates connected viewers. Ranking rows, alliance-selection cards and in-match displays show team names with numbers.

TM field control includes **Show score preview** on desktop and mobile. Live audience/field scores update from score-entry drafts during a match. The visibility choice saves with the tournament; explicitly displayed submitted results remain visible. Automatic saved-result display changes occur only on final submission.

## Compact match controls and PDF reports

The tab bar replaces the main header, with Field Control on the right. New/Open/Save and event-server controls live in Setup. Match selection lists team numbers only, preserves scroll position and centers newly loaded field matches. Prestart displays show a large single 3, 2 or 1.

Reports exports native PDFs for schedules by time/team, team lists, qualification rankings (marked provisional until complete), skills rankings, elimination brackets/finals, match results and awards. PDFs embed the same bundled font as the software, use purple accents and outlined tables; elimination bracket entries contain team numbers only. Large brackets use a suitably sized landscape PDF page to preserve legibility.

## Resizing public displays

Audience, field and pit screens size typography against both window dimensions. Portrait rankings stack upcoming matches underneath; clocks fit their available area without covering teams or scores. Alliance-selection cards rotate through pages every eight seconds when all pairs cannot fit legibly. Large brackets can be panned inside small windows. Narrow/short layouts prioritize the main timer, teams and scores.

Schedule PDFs (by time or team), team-list PDFs and printable HTML schedules highlight teams consistently by organization, with an organization color key. Team lists tint rows; mixed-organization matches highlight individual team numbers. Matching ignores capitalization and repeated whitespace; unassigned organizations stay neutral.

## Legacy display viewer

After starting the event server, open `http://SERVER-IP:8790/simple`. Sign in with the tournament password, choose an audience, field or pit display, and use **Fullscreen** (or the browser's F11 mode).

This separate viewer uses server-rendered HTML, basic table-based CSS, and a small ECMAScript 3 script with XMLHttpRequest. It avoids modules, fetch, promises, CSS Grid/Flexbox and SVG. Sign-in and display selection need no JavaScript. Display pages fall back to a five-second refresh without scripting; supported scripting updates once a second. Rankings and schedules cycle through pages automatically; sponsors rotate. The same font and purple styling are retained with a standard sans-serif fallback.

It is a read-only viewer; match control remains at `/TM`. Existing display URLs retain their normal interface. Actual Seewo hardware/browser testing remains to be done.

### Visual display editor

Double-click `Edit Display Screens.command` beside the app (or in this source folder). Keep its Terminal window open while editing. The editor opens locally in your browser and previews all 12 audience modes, pit rankings/skills, and the field timer using the real display renderer with sample event data. Select a region by clicking it, drag to move it, adjust its scale/visibility, and change screen colors. Switch preview size and VEX IQ/V5 to check resizing. Undo and Reset screen are available. Save layouts, then run `Rebuild Tournament Manager.command`; the rebuilt native, official-server, and authenticated browser displays use the new layouts. No tournament data is changed. Legacy `/simple` retains its independent compatibility layout.

Layout source is `frontend/display-layouts.json`; generated overrides are stored at the `VISUAL DISPLAY EDITOR` marker at the end of `frontend/style.css`, which is already bundled by Mac/Windows builds and served by the event server. Keep both files together when moving source. The editor listens on a random localhost port and validates saves with a session token. Closing it does not discard previously saved layouts. Python 3 is required to run the editor; the packaged tournament app does not require Python.

Display Studio now supports alignment to the screen's left/center/right and top/middle/bottom, plus paragraph alignment. Select any static label in the preview (or a Text entry in Element) to edit wording, font size, weight, and color while preserving the app font. Labels containing `{number}`, `{count}`, or `{time}` must keep those placeholders; the changing event values remain live. Text changes are per screen. Restore label resets wording; Undo and Reset screen also include text/style changes. Saving updates the validated layout JSON, generated CSS, and the text override block in `frontend/displays.js`, all embedded by the next rebuild.

The Logo display cycles through nonempty configured sponsor logos every 12 seconds, repeating in order. With no sponsors it shows the IQ/V5 program logo. This applies to native, official-server and web displays, including the periodically refreshed `/simple` viewer.

Remote Rust TM now uses one Connect entry and shared Matches/TM/Displays navigation. Remote controller and standard web-display clocks use monotonic local countdowns, accept corrections every 5 seconds for all running phases, and resynchronize immediately upon receipt of a phase/active-match/command-generation change. Existing snapshot polling continues to detect pause, resume, reset and abort transitions; no autonomous client ever sends field-enable commands. The host must be rebuilt to expose precise timer values and command-generation IDs.

The unified remote Rust TM menu also includes Hardware. Discover this desktop client's controllers, select a zero-based device index, then connect. Disconnect disables the field. Remote hardware commands use only this desktop client's bundled driver; driver installation and custom driver paths are managed locally on the computer with the device. Hardware changes are blocked during running matches except rescan/disconnect under the existing controller policy.

Remote performance: Matches/TM/Displays/Hardware share a persistent navigation shell. TM opens in-place, using the already loaded state. Timer ticks update the timer node instead of replacing controller inputs/buttons. Remote scoring previews use generated browser rules (`tools/generate-browser-scoring.py`); parity fixtures verify all four bundled games against the Rust scorer. Score edits persist in browser-local drafts keyed by server/event/game/match, and are transmitted only on Save draft or Submit final. Timer, field-setting, hardware and Send to FC actions still go straight to the host. Operator polling does not overlap, controller polling runs once per second, manager polling once per two seconds, and operator responses omit sponsor image bytes (display `/state` keeps them). Server remains authoritative on saved results and physical controller commands.

Remote client controllers: desktop connections grant a narrowly scoped native IPC bridge for the selected server origin and window. Discovery, USB diagnostics and connection run on the client computer. Each native client has its own controller identity; Start assigns the match to that client, preventing other client devices or the server device from enabling for that match. A native 200 ms worker maintains the local countdown and driver heartbeat, applies host pause/abort/phase updates, and disables after 3 seconds without server updates (with the helper's existing heartbeat watchdog as a second guard). Closing the connection disconnects the local driver. Standard web browsers show local hardware as unavailable instead of falling back to the server's USB device. Rebuild both server and desktop clients to use this routing. Physical USB testing is still required.

Field assignment: in a remote desktop client's Hardware tab, discover controllers, choose Assigned field (for example Field 1 or Field 2), then connect the local device. The server registers each connected client against that field. Sending a match to Field 2 activates only the client assigned to Field 2, regardless of which operator presses Start. Duplicate connected assignments are rejected. A field with an expired/disconnected registered controller cannot silently fall back to the server device. Field assignment can be changed while that client is not running a match.

Remote audio: match cues play on the connected computer through its native audio output, with same-origin audio playback as a browser fallback. The sound checkbox is local to that computer. Remote-started/client-controlled matches suppress server audio. All timer corrections (browser and native controller) use a 5-second interval. V5 endgame warnings trigger at 10 seconds; IQ driver-switch warnings remain at 35 and 25 seconds. Pauses, resumes, aborts and end cues are de-duplicated around timer corrections.
