# Contributing to Pioneer

Thanks for your interest. Pioneer is a small, focused project, so a quick note on
scope before you invest time in a change.

## Scope

Pioneer targets Swiss sole proprietorships (Einzelunternehmen) using cash-basis
accounting (Ist-Methode). Contributions that fit that model are welcome.

Things that are deliberately **out of scope**:

- Double-entry bookkeeping
- Legal forms other than Einzelunternehmen (GmbH, AG)
- Cloud sync, accounts, or any server component
- Telemetry or analytics

If you want to propose something that changes one of these, open an issue first
so we can talk it through before you write code.

## Development setup

You need **Node.js 24 or newer**. Older versions fail while building the native
`better-sqlite3` module, usually with an unhelpful error.

```bash
npm install
npm run dev
```

Useful commands:

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Start the app with hot reload                           |
| `npm run typecheck` | Type-check both the Node and the renderer side          |
| `npm run lint`      | ESLint                                                  |
| `npm run format`    | Prettier                                                |
| `npm run build:mac` | Build an unsigned macOS app                             |
| `npm run build:win` | Build an unsigned Windows installer                     |
| `npm run rebuild`   | Rebuild native modules after an Electron version change |

Before opening a pull request, make sure this passes:

```bash
npm run typecheck && npm run lint
```

There is no automated test suite yet. If you are changing anything involving
money, tax calculations, or depreciation, please describe in the pull request how
you verified the result by hand.

## Architecture in one minute

Pioneer is a standard Electron app with three processes:

```
Renderer (Vue 3)  ←→  Preload bridge  ←→  Main process (Node)  ←→  SQLite
```

- `src/renderer/` — Vue 3 views, components, composables. No direct database or
  filesystem access.
- `src/preload/` — the typed `contextBridge` API. Every capability the renderer
  has is declared here.
- `src/main/` — database, IPC handlers (one file per domain in `src/main/ipc/`),
  PDF generation, OCR, and business logic in `src/main/lib/`.
- `src/shared/types.ts` — types used by both sides.

`docs/ARCHITECTURE.md` goes deeper.

## Conventions

**User-facing strings are Swiss German.** Use `ss`, never `ß` — `Grösse`, not
`Größe`. This is not a stylistic preference; `ß` is not used in Switzerland.

**Code, comments, commit messages, and documentation are English.**

**Commits** follow a loose conventional style: `feat:`, `fix:`, `chore:`,
`docs:`, `refactor:`. Not enforced, but it keeps the changelog easy to write.

**Database changes** go through the migration system in `src/main/db.ts`. Never
edit an existing migration — add a new one. Deletions are soft (`deleted_at`);
historical records are never removed, because they may be referenced by a
year-end snapshot.

**IPC handlers** validate their input. Any handler taking a field name for a
dynamic query must use an explicit allowlist rather than a denylist — see the
`mutableFields` pattern in `src/main/ipc/transactions.ts`.

## Pull requests

Keep them focused. One concern per PR is much easier to review than a broad
sweep. Describe what you changed, why, and how you checked it works.

If your change is visible in the UI, a screenshot helps a lot.
