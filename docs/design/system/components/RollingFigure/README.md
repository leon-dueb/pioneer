# RollingFigure

A KPI figure whose digits roll like a split-flap departure board when the value changes. The one place numbers move in Pioneer.

- Style `figure` (28px, 500, tabular). Each digit rolls independently, 300ms ease-out, staggered 24ms from the rightmost digit, so cents settle first.
- Rolls only on a real change caused by the user (payment recorded, expense added). Never on first load, never on a timer.
- Separators (’ and .) stay still. The full value is announced once via `aria-live`, not digit by digit.
- Reduced motion: the new value appears instantly.
- Label above in `label` style, one line of context below in `ink-3`.
