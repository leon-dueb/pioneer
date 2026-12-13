Pioneer is local-first bookkeeping for Swiss sole proprietors. It should feel like a well-run Swiss railway timetable: exact, calm, legible at a glance. One blue signal says "this way". A few moments of warmth come when something is actually done.

## Principles

1. **Quiet by default, loud on purpose.** The working UI is neutral grey and ink, with no colour cast. `signal` appears as a fill at most once per view, on the one action the view exists for.
2. **Numbers are the interface.** Amounts get the best typography on the screen: tabular, right-aligned, Swiss formatted. Decoration never competes with a figure.
3. **Wayfinding over decoration.** Borrow the discipline of Swiss public signage (clear hierarchy, one grid, consistent placement, rows grouped like a departure board), not its assets.
4. **Delight is earned.** Playfulness lives only in milestone moments (paid, closed, empty) and in microcopy. Never in chrome, never on routine clicks.
5. **Paper stays paper.** Invoices and PDFs are white documents in both themes.

## Voice

Pioneer speaks German (de-CH conventions) and addresses the user as **du**, as the app already does. Dry, short, friendly, like a competent Treuhänder who also has a sense of humour. No exclamation marks in routine messages. No emoji.

| Moment              | Write                                                                          | Not                                                     |
| ------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Toast after saving  | Rechnung gespeichert.                                                          | Super! Deine Rechnung wurde erfolgreich gespeichert! 🎉 |
| Payment recorded    | Bezahlt. So soll es sein.                                                      | Zahlung wurde erfolgreich verbucht.                     |
| Empty invoices      | Noch keine Rechnungen. Die erste schreibt sich am schwersten.                  | Keine Daten vorhanden.                                  |
| Empty trash         | Papierkorb leer. Sehr ordentlich.                                              | Keine Elemente gefunden.                                |
| Year-end closed     | Jahresabschluss 2026 erledigt. Gipfel erreicht.                                | Der Jahresabschluss wurde erfolgreich durchgeführt.     |
| Error, IBAN         | Diese IBAN stimmt nicht. Schweizer IBANs beginnen mit CH und haben 21 Zeichen. | Ungültige Eingabe.                                      |
| Destructive confirm | Buchung löschen? Sie landet im Papierkorb.                                     | Bist du sicher?                                         |

Rules: buttons start with a verb ("Rechnung erstellen", "Zahlung erfassen"). Errors say what is wrong and how to fix it. Humour goes in empty states and milestone toasts only, never in errors or confirmations that move money.

## Color

Dark is the primary theme; light is fully supported. Every color is a token. Never write a hex value in a component.

- Grounds, deepest to highest: `bg-sidebar` → `bg-canvas` → `bg-surface` → `bg-raised`. Interaction: `bg-hover`, `bg-pressed`. All grounds are true neutral greys (dark) or white and near-white (light): the colour in the UI comes from content, status and the one signal, never from the background.
- Text: `ink` for content and amounts, `ink-2` for secondary content, field labels and group rows, `ink-3` for column headers, placeholders and timestamps. All three pass 4.5:1 on every ground in both themes.
- Separation is by `line` and `line-subtle`, not shadow. Control borders use `line-control` (3:1).
- **Gletscherblau** (`signal`): a clear glacier blue. Primary button, the sort arrow, the moving flag in `InvoiceTrail`. Text on it is always `on-signal` (white). Blue as text is `signal-text`: lighter on dark grounds, deeper on light ones. The logo uses `logo` (light blue on dark, `ink` on light). Focus rings use `focus-ring`.
- **Status colors are not brand colors.** `positive` (green) = paid/received. `caution` (orange) = due soon/draft. `negative` (raspberry) = overdue/failed. None of them is blue, so a status never looks like a highlight. Every status carries a word, never color alone.
- **Expenses are not errors.** An expense amount is `ink` with a minus sign, never red. Red means something is wrong.

## Typography

One family, set like Swiss signage: **Geist** (OFL, bundled with the app), falling back to Helvetica Neue. **Geist Mono** for identifiers only.

- Scale: `display` 40, `figure` 28, `title` 22, `heading` 15, `body` 14, `small` 13, `label` 12. Stay on the scale.
- No uppercase anywhere in the UI. Hierarchy comes from size, weight and the three ink levels, not from caps.
- Weights: 400 and 600 only, plus 500 for `figure`. No light weights in the UI.
- Left-aligned, flush-left ragged-right. Nothing centred except empty states.
- Page titles are `title`, top-left, one per view. Column headers are `label` (12px, 500, `ink-3`), sentence case, with the unit in the header (“Betrag CHF”). Lists group by period under a month row that carries its own subtotal (see `LedgerTable`).

## Numbers

Amounts are the most important text in Pioneer.

- Swiss format: `CHF 12’480.50`. Right single quote (U+2019) as thousands separator; normalise whatever `Intl.NumberFormat('de-CH')` returns to it, since runtimes differ, point as decimal, always two decimals.
- Negative: true minus `−` (U+2212), not a hyphen: `−1’250.00`.
- Always `font-variant-numeric: tabular-nums`. Always right-aligned in columns. Currency code in `ink-3` before the figure, or once in the column header.
- Dates: `30.10.2026`. Relative dates ("in 3 Tagen") only next to an absolute date.
- IBANs and QR references in `mono`, grouped in fours.

## Space, shape, elevation

- 4px base: `space-1` … `space-12`. Table rows 36px; panels pad `space-4`; sections are `space-6` apart; page gutter `space-8`.
- Corners are soft but restrained: `radius-sm` (8px) for controls, `radius-md` (12px) for panels and dialogs, `radius-full` for status pills.
- Panels sit on a 1px `line`, no shadow. Only floating things (menus, popovers, toasts, dialogs) get `shadow-float`.
- No coloured left-border accents on cards. No gradients anywhere in the UI.

## Motion

Pioneer should feel like a well-made instrument: things respond physically, briefly and in the direction they go. Motion confirms what happened; it never decorates.

| Kind          | Duration  | Easing                   | Example                                    |
| ------------- | --------- | ------------------------ | ------------------------------------------ |
| Press         | 60ms      | ease-out                 | Buttons sink 1px and scale to 98 %         |
| Hover, colour | 120ms     | ease-out                 | Row and button backgrounds                 |
| Small reveal  | 180ms     | cubic-bezier(.3,.7,.2,1) | Menus, popovers, checkbox tick             |
| Travel        | 300–400ms | cubic-bezier(.3,.7,.2,1) | Rolling digits, trail flag hop, row to bin |
| Moment        | 380–900ms | slight overshoot         | Flag plant, receipt print                  |

- Move one property at a time, toward where the thing goes (deleted rows fall toward the bin, filed receipts fly to the tray).
- Routine actions get the press and the confirmation only. Quirky motion (`ReceiptPrint`, the flag plant, the bin gulp) happens at the **end** of a task, never in the middle of typing.
- Figures that change roll digit by digit (`RollingFigure`), and only when the user caused the change.
- Never on page load, never on a timer, never looping.
- `prefers-reduced-motion`: every motion becomes an instant change.
- The catalogue lives in `Tactile`, `InvoiceTrail`, `ReceiptPrint` and `RollingFigure`.
- Durations and easings are tokens (`duration-*`, `ease-*`, `stagger-digit`). Fixed dimensions (`size-*`), type styles (`type-*`) and stacking (`layer-*`) are tokens too. `tokens.css` is generated from `tokens.json` with `npm run build:tokens`.

## Milestone moments

These are the places Pioneer plays. Each has one animation and one line of copy.

1. **Rechnung erstellen.** The editor shows progress as a trail (`InvoiceTrail`); creating the invoice plants the flag on the summit.
2. **Beleg drucken.** Capturing an expense prints a receipt that you tear off into the month's tray (`ReceiptPrint`).
3. **Gipfel erreicht.** Closing the fiscal year uses the same trail, one stop per closing step, and plants the flag once a year.
4. **Leere Zustände.** Empty states get one line of dry copy and a small monoline drawing built from the logo geometry. Never a stock illustration.

## Swiss details and guardrails

- Use: the perforation line (a dashed rule with the scissors glyph) to separate a receipt section; crop marks around document previews; the dotted trail line; the accounting double rule under final totals.
- Do not use: the Swiss cross or Swiss flag (protected by Swiss law in commercial marks), SBB's logo, clock, pictograms or typeface. We borrow the discipline, not the assets.
- **The QR-bill is off-limits.** The payment part and receipt follow the SIX Swiss Payment Standards: black on white, fixed layout, prescribed fonts (Arial, Frutiger, Helvetica or Liberation Sans; check the current SIX implementation guidelines before changing anything). Brand tokens never style it.

## Logo

The mark is the **Gipfelbuch**: a summit with a planted flag over the accounting double rule. Climbers sign the summit book when they arrive; Pioneer is where you sign off your books.

- One colour: `signal` in the app in both themes, `paper-ink` on invoices and PDFs. Never on a `signal` fill, never outlined, never with a gradient.
- Wordmark: "Pioneer" in Geist 600, tracking −0.02em (`type-wordmark-tracking`), right of the mark, cap height ≈ 55 % of the mark height.
- Clear space: the flag's width on every side. Minimum size 16px.
- The app icon is the one place the mark gets depth: the summit and flag as Liquid Glass in front of a translucent ridge, on a Gletscherblau ground. It drops the double rule, which reads as stripes at icon size. `npm run build:icon` builds every platform's icon from the layers. See `AppIcon` and Assets → App icon.

## Iconography

Phosphor (`@phosphor-icons/vue`), **regular** weight at 18px in UI, 16px in dense tables. Use `fill` weight only for an active nav item. Icons are `ink-2` by default and take the colour of the text they sit next to. No emoji anywhere in the UI.

## Focus and accessibility

Keyboard focus is a 2px solid `focus-ring` with a 2px offset in the page colour, on every interactive element. Text pairs are 4.5:1+ in both themes; control borders and icons 3:1+. Status is never colour alone.
