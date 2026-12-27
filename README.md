<p align="center">
  <img src="./assets/logo.svg" width="76" height="76" alt="T3 Code Kanban logo" />
</p>

<h1 align="center">T3 Code Kanban</h1>

<p align="center">An attention-first Kanban, Pipeline, Gantt &amp; Scheduled Tasks workspace built right into T3 Code.</p>

<p align="center">
  <a href="https://github.com/muhammadfarizarya/t3code-kanban/releases/latest"><strong>Releases</strong></a> ·
  <a href="#views">Views</a> ·
  <a href="#key-features">Features</a> ·
  <a href="#install-in-30-seconds">Quick Start</a> ·
  <a href="#development--build-from-source">Dev &amp; Build</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/T3_Code-v0.1.17%20%7C%20v0.1.18-111827?style=flat-square" alt="T3 Code v0.1.17 and v0.1.18" />
  <img src="https://img.shields.io/badge/UI-EN%20%2F%20ID-2563EB?style=flat-square" alt="Bilingual EN and ID UI" />
  <img src="https://img.shields.io/badge/License-MIT-3B82F6?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Binary_Patch-None-10B981?style=flat-square" alt="No Binary Patch" />
</p>

<p align="center">
  <img src="./assets/hero-board-en.jpg" width="100%" alt="T3 Code Kanban Board view with Todo, Running, Needs Review, and Viewed/Archived columns" />
</p>

> Personal fork of [fingerless-527/t3code-kanban](https://github.com/fingerless-527/t3code-kanban) adding **EN/ID bilingual UI**, **Threebot Pipeline**, **Manageable Columns**, **interactive Gantt view with `dd-MM-yyyy` dates**, **native Scheduled Tasks + Cron converter**, **seamless auto-sync**, **Files/Terminal/Git panes**, and **native T3 Code visual alignment**.

---

## Views

Switch between 5 views from the top segmented header:

| View | Purpose | Highlights |
| --- | --- | --- |
| **Board** | Attention-first daily triage | `Todo` (`Todo` / `High` filter), `Running` (live timer & slow alerts), `Needs Review` (Mark all read), `Viewed / Archived`, plus optional **Scheduled** column (minimized by default) |
| **Pipeline** | Multi-stage agent workflow | Dynamic manageable columns (`Todo` → `Plan` → `Execute` → custom presets like `UI Test`, `QA`, `Security`, `Docs` → `Done` / `Archived`), per-column **Threebot Bot** + model + mode (`plan`/`default`), **`Edit prompt`** override modal, and **`Direct`** auto-advance |
| **Projects** | Project-grouped overview | Summary cards per project with quick new-thread actions |
| **List** | Compact tabular triage | Filterable rows with stale-3d selection and batch settle/archive |
| **Gantt** | Timeline & schedule tracking | `Day`/`Week`/`Month` zoom, `Project`/`Status`/`Flat` grouping, **`dd-MM-yyyy`** date format, drag-to-reschedule & edge resize handles, milestone diamonds for due-date-only tasks, collapsed group **summary bars** (merged date span + `% remaining`), collapsible **Unscheduled** tray (click Todo to edit), and collapsible read-only **Scheduled** group |

Need zero distractions? Click **Focus** on **Board** to collapse down to a spacious 2-column **Running + Needs Review** layout.

---

## Key Features

### Threebot Integration & Manageable Pipeline

<p align="center">
  <img src="./assets/hero-pipeline-en.jpg" width="100%" alt="T3 Code Kanban Pipeline view with Plan, Execute, Done columns and searchable Threebot bot picker" />
</p>

- **Native Bot discovery** via T3 Code's `projectEnvironment.readFile` (`.bot/bot.json`, `AGENTS.md` before `<!-- bot:managed:start -->`, `memory/MEMORY.md`, and `.bot/skills/*/SKILL.md`) — no separate auth bypass or direct gateway calls required.
- **Per-column Bot, Model & Prompt**: pick a Threebot Bot (searchable Select2-style picker) and/or model per column, set interaction mode (`plan` uses a structured read-only `/plan` directive across models), and edit or replace each stage's default prompt in a spacious modal.
- **Manage Columns modal**: show/hide columns, reorder with `↑`/`↓`, add custom stages or presets (`UI Test`, `QA`, `Security`, `Docs`), attach Threebot skills or custom checklists, and toggle `Auto-advance`.
- **`Direct` flag**: visible directly in New Task (`N`) and inline Todo edit; when enabled, completing `Execute` automatically advances to the next auto-advance column until `Done`.

#### Assigning Tasks to a Threebot Bot
1. Ensure your Threebot Bot folder is added as a project in the **same T3 Code server** (Threebot creates each Bot folder with `.bot/bot.json`).
2. Open **Kanban → Pipeline** and click the Bot dropdown in any stage column header (`Plan`, `Execute`, or custom columns) to pick a Bot + Model.
3. Create a task (`N`), enable **Pipeline** (or **Direct** for auto-advance), and dispatch or drag the card into a stage — the Bot's instructions (`AGENTS.md`), memory (`memory/MEMORY.md`), and skills (`.bot/skills/*/SKILL.md`) are automatically injected into the run inside your task's repository.

#### Creating a Bot Manually (without Threebot UI)
Add a folder containing `.bot/bot.json` (and optional `AGENTS.md`, `memory/MEMORY.md`, and `.bot/skills/<name>/SKILL.md`), then register that folder as a project in T3 Code:

```text
my-bot/
├── .bot/
│   ├── bot.json            # { "name": "PlanBot", "label": "Architect", "color": "#3b82f6" }
│   └── skills/
│       └── my-skill/
│           └── SKILL.md
├── AGENTS.md               # Standing instructions (text above <!-- bot:managed:start -->)
└── memory/
    └── MEMORY.md           # Optional persistent memory
```

#### Adding a Hermes Agent as a Threebot Bot
If you already use [Hermes Agent](https://github.com/NousResearch/hermes-agent) (`~/.hermes` or `~/.hermes/profiles/<name>`), Threebot includes a built-in one-click importer that brings over your agent's persona, memory, and skills **read-only** (secrets like `.env`, `auth.json`, tokens, and databases are never read or copied):

1. Open **Threebot** on the same machine as Hermes.
2. Go to **Settings → Bots → Import from agents** (or **New Bot → Import from agents**), which opens straight on the **Hermes** tab.
3. Keep the default `~/.hermes` path (or enter a specific profile such as `~/.hermes/profiles/coder`) and click **Look**.
4. Review the preview, choose which Bots, memory files, and skills to import, and click **Import**.
5. Each imported Bot opens as its own T3 Code project/thread and **automatically appears in Kanban's Threebot Bot picker** with its memory & skills ready to use.

| Hermes Agent | Threebot Bot | Notes |
| --- | --- | --- |
| `~/.hermes/` & `~/.hermes/profiles/<name>/` | One Bot per profile | Imported automatically |
| `SOUL.md` (+ `IDENTITY.md`, `PERSONA.md`) | `AGENTS.md` (above managed block) | Injected by Kanban Pipeline |
| `memories/MEMORY.md` & `memories/*.md` | `memory/MEMORY.md` & `memory/notes/` | Deduplicated; never overwrites existing Bots |
| `skills/<name>/SKILL.md` (+ scripts/refs) | `.bot/skills/<name>/` | Available by default in Kanban |
| `cron/jobs.json` / `config.yaml` MCP | Threebot Routines / **Settings → Apps** | Configure after import (see `migrate-from-hermes.md`) |
| `.env`, `auth.json`, `*.db` | **Skipped** (re-enter in **Settings → Vault**) | Secrets are never copied |

> **Tip:** To keep running Hermes itself as an ACP harness under T3 Code, it can also run via `hermes acp` without losing your imported Threebot Bot profile.

### Scheduled Tasks (Cron & Native T3 Code / Threebot Sync)
- Built directly on **T3 Code's persistent server-side `ScheduledTasks` engine** — the exact same scheduler subscribed to by **Threebot Routines**, so schedules keep running when the browser is closed and stay in sync automatically.
- Header **`CalendarClock`** button (with active/failed dot indicator) opens a quick manager modal supporting:
  - **Daily / Weekly (`fixed_time`)** with weekday chips
  - **Interval** (`>= 1 min` with quick presets)
  - **Once (`dd-mm-yyyy HH:MM`)**
  - **5-field Cron converter** (`*/N * * * *`, `0 */H * * *`, `M H * * *`, `M H * * DOW`) with live human-readable preview
  - Quick **Run now**, **Pause/Enable**, **Edit**, **Delete**, and **Full settings** link (`/settings/scheduled-tasks`) for Webhooks, HMAC signatures, and Gate scripts.
- Quick **`Schedule`** button inside **New Task (`N`)** and **Edit Todo** modals.
- Optional **`Scheduled`** column in Board & Pipeline (**minimized by default**; expand via the **`Scheduled`** button in the filter bar) and a default-collapsed read-only **`Scheduled`** group in Gantt.

### Gantt & `dd-MM-yyyy` Date Range Picker

<p align="center">
  <img src="./assets/hero-gantt-en.jpg" width="100%" alt="T3 Code Kanban Gantt view with dd-MM-yyyy date bars, milestone diamond, Today marker, and Unscheduled tray" />
</p>

- Optional **`Start date` / `Due date`** picker in New Task, inline Todo edit, Edit Todo modal, Preview Drawer header, and Gantt rows/tray.
- Always displays **`dd-MM-yyyy`** (day-month-year) with typed input (`dd-mm-yyyy`, `dd/mm/yyyy`, or `yyyy-mm-dd`), quick chips (`Today`, `Tomorrow`, `+3d`, `+1w`, `Clear`), and automatic healing of legacy 2-digit `00xx` years (e.g., `0026-12-27` → `2026-12-27`).
- Compact `dueDate` badge appears on Board, Pipeline, and Todo cards **only when set** (highlighted in error style when overdue).

### Seamless Auto-Sync (`.t3-kanban/backlog.json`)
- **Zero-setup sync**: automatically picks an anchor (latest existing `.t3-kanban/backlog.json`, else scratch project, else first active project).
- **Live cross-device updates**: debounced push (600ms), window-focus pull, and 20s polling (paused automatically while the tab is hidden).
- **Show-only-on-error indicator**: stays invisible when healthy; shows a warning icon with Retry, anchor switcher, and collapsible **Manual backup (JSON)** export/import only if sync fails.
- Syncs Todos, Tags, Pipeline defaults, per-thread pipelines, and thread Start/Due schedules.

### Preview Modal, Files, Terminal & Git
- **Centered native T3 timeline** with inline approvals, `ask_question`, Plan Ready controls, **Git Diff split pane**, HTML/PPT/PDF preview, and draggable divider.
- **Files browser pane** with **`Ctrl+P`** quick file open and **`Ctrl+Shift+F`** content search overlay.
- **Native Ghostty Terminal pane** right inside the preview drawer.
- **Git Actions popover** (`Commit`, `Push`, `PR`) with icon-only header controls (`Files`, `Terminal`, `Git`, `Archive`) and tooltips.
- **`/`, `$`, and `@` autocomplete** for commands, skills (provider + Threebot), and project files/folders in New Task, Column Prompt, inline Todo edit, Edit Todo modal, and Preview quick reply.
- **Usage & Limits** button in the header (warning/critical severity dot, opens full `/usage` view).

### Visual System & Localization
- Aligned with native T3 Code tokens (`surface-glass`, `dialog-glass`, `dropdown-glass`, `ToggleGroup`, `Badge`, `Kbd`, Light & Dark dual-mode colors) and searchable Portal Select2-style pickers for **Project** and **Threebot Bot**.
- Bilingual **English (`EN`)** and **Bahasa Indonesia (`ID`)** toggle in the top bar.

<p align="center">
  <img src="./assets/hero-modal-en.jpg" width="100%" alt="T3 Code Kanban Preview Modal with Files, Terminal, Git, Archive controls, and Git Diff split pane" />
</p>

---

## Install in 30 seconds

Matches **T3 Code v0.1.17** & **v0.1.18** via **View → Use Custom Frontend…**

| Platform | Command |
| --- | --- |
| **macOS / Linux** | `curl -fsSL https://raw.githubusercontent.com/muhammadfarizarya/t3code-kanban/main/scripts/install-release.sh \| bash` |
| **Windows (PowerShell)** | `irm https://raw.githubusercontent.com/muhammadfarizarya/t3code-kanban/main/scripts/install-release.ps1 \| iex` |

Then in T3 Code:

1. Open **View → Use Custom Frontend…**.
2. Select the unpacked `dist` folder containing `index.html` (default: `~/.t3code-kanban/dist`) and click **Trust & Use**.
3. Open **Kanban** in the sidebar.

---

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | Open New Task modal from the board |
| `/` | Focus the search input (or autocomplete inside prompt inputs) |
| `$` / `@` | Autocomplete skills / project files & folders in prompt inputs |
| `Ctrl+P` / `Cmd+P` | Quick file search inside the Files preview pane |
| `Ctrl+Shift+F` / `Cmd+Shift+F` | Content search inside the Files preview pane |
| `Enter` / `Shift+Enter` | Save new task to Todo (or send quick reply) / insert newline |
| `Cmd+Enter` / `Ctrl+Enter` | Dispatch new task immediately from modal |
| `Cmd+Shift+D` / `Ctrl+Shift+D` | Mark viewed & jump to next review item |
| `Cmd+Shift+A` / `Ctrl+Shift+A` | Archive inside modal & jump to next review item |
| `Alt+←` / `Alt+→` | Step to previous / next thread inside preview modal |
| `Esc` | Close active popover, split pane, or modal (keeps drafts) |
| `Cmd+V` / `Ctrl+V` | Paste screenshots or files directly into new task or reply |

---

## Development & Build from Source

Requires `git`, `node`, `pnpm`, and `vp` (Vite+ CLI, matching upstream `pingdotgg/t3code`).

### Safe dev proxy against live `t3@0.1.17` (with Threebot)
```bash
./scripts/dev-v0.1.17.sh
```
Serves the Kanban dev frontend on `:5743` proxying your running `t3@0.1.17` (`:3773`) without restarting the backend or Threebot.

### Isolated dev server (`v0.1.18`)
```bash
./scripts/dev.sh
```

### Sync overlay after edits
```bash
./scripts/sync-overlay.sh && ./scripts/dev-v0.1.17.sh --sync-only
```

### Build production bundle
```bash
./scripts/build-from-source.sh v0.1.18
```
Outputs a clean `dist/` folder ready for **View → Use Custom Frontend…**.

---

## "Wait — what does this touch?"

- **App binary:** Untouched. Uses T3 Code's built-in Custom Frontend loader.
- **Your data:** Stored in your T3 Code server (threads & scheduled tasks), browser `localStorage`, and optional `.t3-kanban/backlog.json` inside your chosen anchor workspace. The only optional outbound request is a silent once-per-24h GET to `api.github.com/repos/muhammadfarizarya/t3code-kanban/releases/latest` for the update badge.
- **Reverting:** Open **View → Use Default Frontend** to return to stock T3 Code in one click.

---

## Attribution, Disclaimer & License

Fork maintained by **[muhammadfarizarya](https://github.com/muhammadfarizarya/t3code-kanban)**. Originally created by **会飞的三十 ([fingerless-527](https://github.com/fingerless-527/t3code-kanban))**.

> **Unofficial community project:** This is an independent, unofficial custom frontend extension and is not affiliated with, sponsored by, or endorsed by T3 Tools, Inc. "T3 Code" is a trademark of T3 Tools, Inc.

Released under the [MIT License](LICENSE) (see [NOTICE](NOTICE)). Built on top of [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (MIT).
