# Button

Quiet is the default: **signal** is the one primary action per view, everything else is the neutral button or ghost.

| Variant          | Use when                                                                  |
| ---------------- | ------------------------------------------------------------------------- |
| `pn-btn--signal` | The action the view exists for ("Rechnung erstellen"). Once per view.     |
| `pn-btn`         | Secondary actions.                                                        |
| `pn-btn--ghost`  | Cancel, dismiss, toolbar actions.                                         |
| `pn-btn--danger` | Destructive actions. Outline only; the confirm dialog carries the weight. |

- Height 32px, `radius-sm`, padding `space-3`. Label: verb first, sentence case.
- Text on signal is `on-signal` (dark ink), never white.
- A keyboard shortcut may sit inside as `pn-kbd`.
- Disabled buttons keep their label readable and say why in a tooltip.
