# Migration from the current tokens

The app's current tokens live in `src/renderer/src/assets/main.css`. Every old name maps to one new token, so the code change can be done mechanically. Two mappings are intentional changes in meaning; they are marked.

| Current token                                                 | New token                                      | Note                                                       |
| ------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| `--bg`                                                        | `bg-canvas`                                    |                                                            |
| `--bg-surface`                                                | `bg-surface`                                   |                                                            |
| `--bg-elevated`                                               | `bg-raised`                                    |                                                            |
| `--bg-hover`                                                  | `bg-hover`                                     |                                                            |
| `--bg-active`                                                 | `bg-pressed`                                   |                                                            |
| `--bg-sidebar`                                                | `bg-sidebar`                                   |                                                            |
| `--text-primary`                                              | `ink`                                          |                                                            |
| `--text-secondary`                                            | `ink-2`                                        |                                                            |
| `--text-muted`                                                | `ink-3`                                        |                                                            |
| `--text-inverted`                                             | `on-signal`                                    | Only used on accent fills today                            |
| `--border`                                                    | `line`                                         |                                                            |
| `--border-subtle`                                             | `line-subtle`                                  |                                                            |
| `--border-strong`                                             | `line-control`                                 | Now guaranteed 3:1                                         |
| `--accent`                                                    | `signal`                                       | Green becomes gold (Alpgold)                               |
| `--accent-hover`                                              | `signal-hover`                                 |                                                            |
| `--accent-bg`                                                 | `signal-wash`                                  |                                                            |
| `--accent-ink`                                                | `on-signal`                                    |                                                            |
| `--success`, `--success-bg`                                   | `positive`, `positive-wash`                    |                                                            |
| `--danger`, `--danger-bg`                                     | `negative`, `negative-wash`                    |                                                            |
| `--warning`, `--warning-bg`                                   | `caution`, `caution-wash`                      |                                                            |
| `--info`, `--info-bg`                                         | `ink-2`, `bg-hover`                            | **Changed:** info notices are neutral, not accent-coloured |
| `--dashboard-income*`                                         | `positive`, `positive-wash`                    | Folded into status set                                     |
| `--dashboard-expense*`                                        | `ink`, `bg-surface`                            | **Changed:** expenses are not errors, so no red            |
| `--dashboard-pending*`                                        | `caution`, `caution-wash`                      |                                                            |
| `--dashboard-overdue*`                                        | `negative`, `negative-wash`                    |                                                            |
| `--sidebar-active-bg`                                         | `bg-pressed`                                   | Active item also gets `signal-text` label                  |
| `--input-bg`                                                  | `bg-surface`                                   |                                                            |
| `--input-border`                                              | `line-control`                                 |                                                            |
| `--input-focus`                                               | `focus-ring`                                   |                                                            |
| `--paper`, `--paper-ink`                                      | `paper`, `paper-ink`                           | Now pure white in both themes                              |
| `--radius-sm` 8px                                             | `radius-sm` 4px                                | Tighter                                                    |
| `--radius-md` 10px, `--radius-lg` 12px                        | `radius-md` 6px                                | Two steps merge into one                                   |
| `--font-sans` (system stack)                                  | `font-sans` (Geist, bundled)                   | Bundle the OFL font with the app                           |
| `--text-display`, `--text-page-title`, `--text-section-title` | `type-display`, `type-title`, `type-heading`   | Full type scale now in tokens                              |
| `--z-modal`, `--z-dropdown`, `--z-toast`                      | `layer-dialog`, `layer-popover`, `layer-toast` | Popovers now sit above dialogs                             |
