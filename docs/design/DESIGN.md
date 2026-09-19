# Pioneer Design System

## Purpose

Pioneer is a local-first accounting application for one self-employed person in Switzerland. It supports real financial decisions, invoice collection, bookkeeping, depreciation and preparation of Swiss tax form 14. The interface must feel calm enough for daily use and exact enough for year-end work.

This document defines the direction represented by `pioneer-reference.html`. The reference is not production markup. It is the source of truth for hierarchy, density, colour, typography, component character and interface language when the Vue application is implemented.

## Design position: the quiet Swiss ledger

Pioneer combines the directness of a well-kept ledger with the calm editing model of a document tool. It should feel like a precise working surface, not a dashboard assembled from interchangeable cards.

Four principles govern the system:

1. **Structure before decoration.** Alignment, rules, spacing and type weight explain the interface. Containers are used only when they express a real boundary.
2. **Money deserves typographic precision.** Amounts use tabular lining figures, consistent alignment and explicit CHF notation. Financial totals are prominent without becoming promotional.
3. **Colour carries meaning.** Fir green identifies Pioneer and marks the primary action, current location and confirmed state. Amber and red are reserved for attention and risk. Neutral information stays neutral.
4. **Local and trustworthy.** The application states when data is stored locally, explains calculations in plain language and never implies that an estimate is a filed tax result.

The memorable gesture is the ledger rule: key information is organised between deliberate horizontal lines, with columns aligned across labels and amounts. This gives Pioneer a specific financial character without imitating paper forms everywhere.

## What Pioneer avoids

- No purple or indigo product palette.
- No gradients in application chrome.
- No soft shadow under every panel.
- No collection of identical rounded metric cards.
- No icon inside a coloured square as a default component.
- No uppercase eyebrow labels used as decoration.
- No oversized marketing-style dashboard numbers without explanatory context.
- No colour-coding when position, label or typography already communicates meaning.
- No ambiguous tax claims such as “ready to file” when checks are outstanding.

## Colour system

### Light theme

| Token              | Value     | Role                                                          |
| ------------------ | --------- | ------------------------------------------------------------- |
| `--canvas`         | `#F7F7F4` | Main working background; cool mineral paper rather than cream |
| `--sidebar`        | `#EFEFE9` | Slightly darker navigation plane                              |
| `--surface`        | `#FCFCF9` | Inputs, toolbars and bounded content                          |
| `--surface-subtle` | `#F3F3EE` | Document stages, hover states and secondary zones             |
| `--ink`            | `#202622` | Primary graphite text                                         |
| `--ink-secondary`  | `#5B625D` | Supporting text and controls                                  |
| `--ink-tertiary`   | `#6B726C` | Metadata and low-emphasis information                         |
| `--line`           | `#D9DCD5` | Standard rules and field borders                              |
| `--line-strong`    | `#B8BEB7` | Section boundaries and totals                                 |
| `--accent`         | `#27614D` | Pioneer fir green                                             |
| `--accent-wash`    | `#E2ECE6` | Selected and explanatory accent background                    |

The light theme is intentionally neither white SaaS chrome nor warm lifestyle beige. Its cool, slightly green mineral neutrals make white invoice paper visibly distinct from the application surface.

### Dark theme

| Token              | Value     | Role                                       |
| ------------------ | --------- | ------------------------------------------ |
| `--canvas`         | `#191D1A` | Deep green-charcoal work surface           |
| `--sidebar`        | `#151916` | Receded navigation plane                   |
| `--surface`        | `#1E231F` | Fields and bounded content                 |
| `--surface-subtle` | `#242A25` | Secondary and hover surfaces               |
| `--surface-raised` | `#292F2A` | Selected segmented controls                |
| `--ink`            | `#EEF1EC` | Primary text, softened from pure white     |
| `--ink-secondary`  | `#AFB6AF` | Supporting text                            |
| `--ink-tertiary`   | `#7F8981` | Metadata                                   |
| `--line`           | `#343B35` | Standard rules                             |
| `--line-strong`    | `#505A52` | Strong boundaries                          |
| `--accent`         | `#91B9A4` | Desaturated eucalyptus accent              |
| `--accent-wash`    | `#253D31` | Selected and explanatory accent background |

Dark mode is designed as a distinct material: charcoal ink, oxidised green and softened text. Paper previews remain light because they represent exported documents. This stable paper colour also gives users a reliable impression of the final invoice or receipt.

### Semantic colour

- Positive: `#2F6B4F` light / `#94C1A6` dark.
- Warning: `#8A6324` light / `#D3AD6B` dark.
- Danger: `#A0473F` light / `#DC958D` dark.
- Status must always include a text label or other non-colour cue. Small dots reinforce meaning but never carry it alone.
- Large areas of semantic colour are avoided. Use a wash only when the whole region shares that state.

## Typography

The reference uses the local stack `Avenir Next`, `Avenir`, `Helvetica Neue`, `Helvetica`, `Arial`, `sans-serif`. This keeps the file self-contained and gives macOS builds a humanist grotesk with excellent numerals. Production may license and bundle a Swiss grotesk later, but must preserve the proportions and weight relationships below.

| Use                 | Size / line height | Weight  | Notes                                                       |
| ------------------- | ------------------ | ------- | ----------------------------------------------------------- |
| Page title          | 22 / 26 px         | 620     | Tight `-0.035em` tracking                                   |
| Contextual headline | 27–32 / 1.15       | 560     | Used once per overview or workflow, never for every section |
| Section heading     | 14 / 20 px         | 650     | Sentence case                                               |
| Body                | 14 / 20 px         | 400–500 | Keep explanatory lines below roughly 75 characters          |
| Control text        | 12–14 / 17 px      | 500–600 | Verbs name the resulting action                             |
| Metadata            | 10–12 / 16 px      | 400–500 | Muted, but must retain accessible contrast                  |
| Large amount        | 23–31 / 1.1        | 560     | Tabular lining figures and tight tracking                   |

All amounts and dates use `font-variant-numeric: tabular-nums lining-nums`. Amount columns are right-aligned. Use the Swiss thousands separator (`’`) and a decimal point: `CHF 31’064.50`. Do not mix `CHF` prefixes with trailing currency labels in the same view.

Avoid all-caps interface labels. The uppercase `PIONEER STUDIO` inside the sample invoice is document branding, not application chrome.

## Spacing and geometry

The base spacing unit is 4 px. Preferred steps are 4, 8, 12, 16, 20, 24, 32, 40 and 48 px.

- App sidebar: 226 px wide at the reference viewport, with a 208 px compact desktop fallback.
- Page header: 84 px high with 32 px horizontal padding.
- Main page inset: 30–34 px. Working content may be centred and capped between 1010 and 1220 px.
- Primary vertical section gap: 32–40 px.
- Table and ledger rows: 54–68 px depending on the amount of metadata.
- Radius: 3 px for nested controls, 5 px for standard controls, 8 px only for larger functional regions.
- Do not apply one radius to everything. Ledger rows and section rules have no rounded container.
- Shadows are reserved for physical document previews and temporary overlays. Application surfaces use colour and borders.

## Layout system

Pioneer is a fixed desktop application. The global frame is a persistent sidebar and a flexible main workspace. There is no mobile navigation and no responsive stacking requirement.

```text
┌──────────────────────┬──────────────────────────────────────────────────┐
│ Pioneer          2026│ Page title                         Page actions   │
│                      ├──────────────────────────────────────────────────┤
│ Overview             │                                                  │
│ Einnahmen            │  Context / headline                             │
│ Erfassen             │                                                  │
│ Jahresabschluss      │  ── aligned ledger summary ───────────────────  │
│                      │                                                  │
│ Verwaltung           │  Primary working area       Secondary context   │
│ ...                  │                                                  │
│                      │                                                  │
│ ● Lokal gespeichert  │                                                  │
│ Einstellungen        │                                                  │
└──────────────────────┴──────────────────────────────────────────────────┘
```

All content is left-aligned except numerical columns and compact document metadata. Centring is limited to the physical invoice or receipt on its preview stage.

## Navigation

The sidebar is quiet and persistent. Icons are 17 px single-colour line drawings with a consistent 1.55 px stroke. They are never placed on coloured tiles.

The active item uses three coordinated but subtle cues: fir-coloured 2 px rule, faint selection wash and slightly stronger label weight. Hover uses only a neutral surface change. Counts are right-aligned and tertiary.

“Lokal gespeichert” sits near the bottom because locality is a trust property, not a promotional badge. If the persistence state changes, use explicit alternatives such as “Änderungen werden gespeichert” or “Sicherung fehlgeschlagen”.

## Page patterns

### Overview

The overview answers three questions in order:

1. Is the bookkeeping current?
2. What money has moved?
3. What needs attention?

The three financial figures share one ruled ledger band rather than three cards. Labels explain the accounting basis. The net cash flow explicitly says it is neither a bank balance nor taxable profit.

Open amounts and recent activity are simple ruled lists. The side column reports year-end readiness as actionable checks rather than a decorative progress chart.

### Income list and invoice detail

Income uses a master-detail layout so selection and document review remain visible together. Filters are text tabs with one underline, not pills. The selected row uses the same active rule as the sidebar.

The invoice preview is the only elevated object. Its white paper remains stable in dark mode. The primary detail action is the most likely next action; low-frequency actions recede into quiet buttons or the overflow menu.

### Entry workflow

Income and expense share one “Erfassen” entry point. A compact switch at the start of the workflow selects the transaction type. The uploaded source stays on the left and structured fields stay on the right, allowing direct visual comparison.

The interface distinguishes full cash movement from tax-relevant business share in plain language. Calculated consequences appear directly under the affected field and again in a restrained summary note before saving.

### Year-end report

The year-end screen resembles a working paper rather than a celebratory completion dashboard. Numbered rows are appropriate here because they map to an ordered reporting structure. Each line states its source or unresolved check.

The right rail provides a sticky provisional calculation. “Voraussichtlich” and the tax-advice disclaimer are mandatory until the period is formally closed. The primary action resolves open checks; export is available but visually secondary.

### Settings

Settings use a narrow local navigation and document-like sections separated by horizontal rules. Avoid wrapping every group in a card. Irreversible or legally consequential settings must include a short explanation before the control.

## Components

### Buttons

- Primary: solid accent, used once per action group. Examples: “Vorgang erfassen”, “Ausgabe speichern”.
- Secondary: surface background and standard border.
- Quiet: transparent, used for cancellation and low-frequency actions.
- Danger: quiet or bordered red treatment unless the destructive action is the sole purpose of a confirmation dialog.
- Labels use direct Swiss German verbs. “Änderungen speichern” is preferable to “Bestätigen”.

### Fields

Fields are 37 px high, 5 px radius and use a one-pixel rule. Labels sit above the field and are sentence case. Supporting text explains consequences, not obvious input mechanics.

Focus uses a visible 2 px accent outline with a 2 px offset. Validation errors use red border, a concise inline explanation and an error summary when multiple fields fail.

### Tables and lists

Use rows and column alignment before placing data inside a bordered panel. Column headings are 10–11 px and remain sentence case. Amounts are right-aligned. Secondary identifiers and statuses appear below the primary entity name.

Selection never relies on background colour alone: use the 2 px accent rule and an accessible state announcement in production.

### Status

Status is a text label with a small dot. Pills are reserved for genuinely compact, categorical states when space is constrained; they are not the default. Prefer “Offen”, “Bezahlt”, “Entwurf”, “Zu prüfen” and “Überfällig”.

### Document preview

Document previews represent printable output and therefore use a fixed white or slightly off-white paper colour in both themes. A directional shadow is acceptable here because it communicates physical layering. Application chrome must not copy that elevation.

### Toggles

Toggles are used only for immediate binary settings. Settings that change accounting treatment require a labelled choice, warning or confirmation rather than a casual toggle.

## Interaction and motion

- Screen changes are immediate. This is a working desktop tool, so route transitions do not animate.
- Hover and pressed feedback should be short and limited to the affected control.
- The only standard CSS transition in the reference is the toggle thumb at 140 ms.
- Respect `prefers-reduced-motion`; no essential meaning may depend on motion.
- Preserve keyboard focus through navigation and dialog close.
- Opening a record should retain list scroll position when the user returns.
- Theme selection should persist locally in production and be available from both the sidebar and settings.

## Light and dark theme behaviour

Theme switching changes more than luminance:

- Light mode separates a mineral canvas from warm-white documents.
- Dark mode shifts to green-charcoal rather than neutral black, and uses eucalyptus instead of bright green.
- Borders gain enough contrast in dark mode to maintain structure without glowing.
- Secondary text is deliberately brighter in dark mode because thin grey type loses legibility on charcoal.
- Semantic colours are separately tuned for each theme.
- Exported documents, receipts and QR bills do not inherit the application theme.

Production should default to the operating-system preference on first launch, then respect the user’s explicit choice.

## Language and content

All interface text uses Swiss Standard German:

- Always `ss`, never `ß`.
- Use Swiss forms such as `Strasse`, `Geschäftsjahr` and `Mehrwertsteuer`.
- Dates should be unambiguous: `19. September 2026` in prose and `19.09.2026` in compact fields.
- Prefer plain accounting language, with a brief explanation where a term can be misunderstood.
- Do not call cash flow “Gewinn”, an imported document “verbucht” before validation, or an estimate a filed result.
- Warnings state what needs attention and how to resolve it. Avoid vague copy such as “Etwas ist schiefgelaufen”.

## Accessibility

- Meet WCAG 2.2 AA contrast for text and essential controls in both themes.
- Every icon-only control needs an accessible name.
- Do not encode positive, warning or danger states by colour alone.
- Keyboard focus must be visible on all interactive elements.
- Use native buttons, inputs, selects and headings wherever possible.
- Master-detail selection must expose `aria-selected` in production.
- Announce saved, failed and recalculated states through an appropriate live region without stealing focus.
- Minimum pointer target is 34 px in this desktop interface; frequently used primary controls should be at least 36 px.

## Data integrity in the interface

The design must reinforce the accounting model:

- Always state the period and basis for a summary figure.
- Show whether an amount reflects full cash movement, business share or tax calculation.
- Keep source documents visible during data entry where possible.
- Mark provisional and final numbers explicitly.
- Never hide rounding, currency or negative value treatment.
- Confirm destructive changes to payments, issued invoices, closing entries and assets.
- Local saving and backup are different states and must be communicated separately.

## Implementation guidance

The Vue application should map the reference tokens into the existing CSS/Tailwind theme rather than copying component markup verbatim. Build primitives for buttons, fields, status labels, ledger rows, page headers and document stages. Keep domain layouts—invoice split view, entry editor and year-end working paper—specific to their workflows.

Use route-aware navigation, persisted theme state and real accessible selection semantics in production. Avoid adding a generic `Card` wrapper around every reference region: if a component only needs spacing and a rule, implement spacing and a rule.

## Reference inventory

`pioneer-reference.html` contains five switchable views:

1. Overview with financial ledger, open items, recent activity and close readiness.
2. Income list with invoice master-detail preview.
3. Shared income/expense entry workflow with receipt comparison.
4. Year-end report and provisional form 14 calculation.
5. Company, VAT and local-data settings.

The reference also demonstrates light and dark themes, desktop navigation, filter controls, selection, toggles, document preview treatment and Swiss German interface copy.
