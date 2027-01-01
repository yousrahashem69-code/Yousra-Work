# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

This repository (public, `yousrahashem69-code/Yousra-Work`; never commit secrets or private data) holds one project per folder. So far there is one: `flowlane/`. Run every command below inside that folder; all paths below are relative to it.

Flowlane is a Kanban project-management web app in plain JavaScript (ES modules), built with Vite. Supabase provides sign-in and storage. There is no UI framework, linter or test suite. Google Fonts supplies Inter and Sora.

`kanban.html` is the original single-file version, kept as a backup. The app does not use it; make changes in `index.html` and `src/`.

## Commands

- `npm install`: first-time setup
- `npm run dev`: development server at http://localhost:5173
- `npm run build`: production files in `dist/`
- `npm run preview`: serves the built files at http://localhost:4173

Every push to `main` builds the app and publishes it at https://yousrahashem69-code.github.io/Yousra-Work/ (GitHub Pages, `.github/workflows/deploy.yml`). `base: './'` in `vite.config.js` keeps paths relative because the site is in a subfolder; do not use paths that start with `/` in the code.

## Architecture

`index.html` holds all static markup, including the dialogs. `src/main.js` handles the session, opens the person's boards and renders. `body[data-view]` (`loading`, `auth`, `failed`, `app`) decides which screen shows. The listener files are imported through `src/events.js` only after the boards have loaded, because they expect `state` to exist; add new listener files there, not in `main.js`.

Several modules import each other in a circle (for example `persistence` and `render`). This works because they only call each other inside functions. Do not use another module's import at the top level of a file unless it comes from `constants.js`.

**Data flow.** There is one shared `state` object in `src/state.js`, saved whole as JSON. Other modules may change its contents but must call `setState()` to replace it:

`state { activeBoardId, theme, me, boards[] }` → `board { id, name, columns[], tasks[], activity[] }`

- Tasks sit in one flat array per board and point to their column through `colId`. Their order in that array is their order on the board.
- `ui` holds the current page, search, filters and sort. It is not saved.
- `board()`, `task(id)` and `column(id)` look only at the active board.

**Changing data.** Call `pushUndo()` first, then mutate `state`, then `commit('activity text')`, which logs, saves and re-renders everything. Undo restores full JSON snapshots (up to 30), so a change without `pushUndo()` is lost or bundled into an older step.

**Storage.** `Store` in `src/storage.js` is the only code that reads or writes boards. It always sends and receives the whole `state`; two database functions convert it to and from tables: `save_workspace(p_data, p_base_version)` writes only the rows that changed, in one transaction, and `load_workspace()` returns `{ version, data }`.

- `save()` waits 250 ms, then `Store.save()` sends one copy at a time. Unsent work is also kept in `localStorage` under `flowlane:unsaved:<user id>` and retried.
- Every update names the version it was based on. If another device saved first, `save_workspace` returns null and writes nothing, the newer copy is loaded through `Store.onRemote`, and undo history is cleared. Always write through `save_workspace`: changing the tables directly skips this check, and the next save from an open app will undo it.
- Coming back to the tab calls `Store.refresh()`. There is no realtime sync.
- On a first sign-in, boards from before sign-in existed (`flowlane:v1` in `localStorage`) are copied into the account once.
- `normalise()` fills in missing fields on load, so a new task or board field needs a default there as well as in `blankTask()`, `seed()` or `newBoard()`. **It also needs a database column and a line in both functions, otherwise it is silently lost on save.**

**Supabase.** The project is "Yousra's Project" (`nlpjtxbsxsunbaholgze`). The URL and publishable key are in `src/supabase.js`, and `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` override them, which is how to test against a fake server. Tables: `workspaces` (one row per person: settings and `version`) → `boards` → `board_columns` and `activity`; `tasks` → `checklist_items`, `comments`, `attachments`. Ids come from the app and are unique only within a board, so every key starts with `user_id, board_id`; deletes cascade down. Row level security limits signed-in people to their own rows, and `anon` has no access. Schema changes are applied as migrations and mirrored in `supabase/migrations/`.

**Rendering.** `renderAll()` rebuilds the HTML with template strings. Handlers on board contents are therefore delegated from `#board` using `data-*` attributes; listeners attached directly to cards or columns disappear on the next render.

**Task modal.** It edits `draft`, a copy of the task. Nothing reaches `state` until `saveTaskModal()`.

## Things to know before changing it

- **Escaping:** user text must go through `esc()` before it enters a template. Activity text and toast messages are inserted as raw HTML, so callers must escape names inside them. Imported or shared data could carry unsafe HTML in `activity[].text`.
- **Column meaning comes from its title:** `kindOf()` matches words such as "done", "review" or "backlog", then falls back to column position. Renaming a column can change the dashboard figures and overdue status.
- **"Completed this week"** uses `completedAt`, which `syncCompleted()` maintains from inside `commit()`: set when a task reaches a done column, cleared when it leaves. Do not set it by hand, and do not use `updatedAt` for this.
- **Dates:** due dates are `YYYY-MM-DD` strings in the computer's local time. Use `localDay()`, `todayStr()` and `daysUntil()`; `toISOString()` gives the UTC day, which is wrong in Cairo just after midnight.
- **Theme:** colours are CSS variables in `:root`, overridden under `html[data-theme="dark"]`. Label, member and column-dot colours are hard-coded in the script and do not change with the theme.
- **Icons** are `<symbol>` elements at the top of `<body>`, used as `<use href="#i-name">`.

## Current limits

- `MEMBERS` and `LABELS` are fixed lists in the code, and the member names are sample data. The "Working as" picker is separate from the signed-in account.
- Boards are private to one account. Sharing a board with other people is not built; every table is keyed by `user_id`, so it needs a membership table and new security rules.
- There is no "forgot password" flow.
- Sign-up needs email confirmation. Supabase's built-in email only reaches members of the Supabase organization and is heavily rate-limited, so other people need a custom SMTP service set up first.
- Attachments store only the file name and size, not the file.
- `exportBoard()` and `importBoard()` work in code but no button calls them.
