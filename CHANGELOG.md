# Changelog

All notable changes to Pioneer are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.2] — 2026-12-13

### Changed

- The app icon is now a Liquid Glass icon on a Gletscherblau ground, made in Apple's Icon Composer
  format: from macOS 26 the system draws its glass and its dark, clear and tinted looks. Windows,
  Linux and older macOS get images rendered from the same file

## [1.3.1] — 2026-12-13

### Changed

- Pioneer looks for a new version on every launch, not only when asked
- New macOS app icon in the Gletscherblau palette, built by `npm run build:icon` like the Windows
  and Linux icons
- On the Mac, a new version is announced in the sidebar and under Einstellungen → Updates, with a
  button to its download page; unsigned Mac builds cannot install updates by themselves, so the
  automatic install failed with a code-signature error. Windows keeps installing updates itself

### Fixed

- The Mac app of 1.3.0 quit at once on launch: macOS refused to load its Electron framework into
  the ad-hoc signed app

## [1.3.0] — 2026-12-12

### Added

- MIT license, contribution guide, security policy, and issue templates
- Changelog
- Atomic invoice, imported-income and expense/equipment-purchase services with real durability
  and payment-command tests, replacing several fragmented, non-atomic write paths
- Persistent trash (`Papierkorb`) for invoices, transactions, assets, customers, time entries and
  invoice templates, with explicit, conflict-checked restore, now with its own screen
- Shared, tested cash-flow and Formular-14 profit calculation used by both the app and the
  exported year-end PDF, closing a real discrepancy where a business expense paid privately from a
  non-deductible category could inflate the exported PDF's private-contributions figure without
  appearing that way in the app
- Closed-year (finalised year-end) guards on expense, invoice, invoice-line and asset-sale
  mutations; a closed December bill or invoice can still legitimately receive a January payment
- Configurable FAK Thurgau contribution rate in Settings (enable/disable, editable rate), shown
  alongside the AHV self-employed estimate as a secondary, explicitly-approximate figure in the
  year-end summary — neither is guessed when unconfigured
- New interface on Pioneer's design system (`docs/design/system`): neutral grey grounds with one
  blue signal colour (Gletscherblau); one token source for colour, type, size, motion and layers;
  dark and light themes (Dunkel, Hell, System) without a flash on start; bundled Geist fonts;
  Swiss amount and date formatting throughout
- New navigation: Übersicht, Einnahmen (Rechnungen and Vorlagen), Ausgaben, Buchungen, Anlagen,
  Zeiterfassung, Kunden, Jahresabschluss; a global Erfassen menu (⌘N), a year switcher listing the
  years with data, a Papierkorb count, and a German application menu with ⌘N, ⌘F and ⌘S
- Every list rebuilt as a ledger: search including amounts, status counts, month groups with
  subtotals, totals that say what they include, a docked detail panel and keyboard navigation
- Invoice editor on one page with a section trail and a live PDF preview of the unsaved draft;
  imported invoices can be corrected; billing time returns to Zeiterfassung
- Small records (customers, time entries, private bookings, categories, projects, templates, assets)
  edit in a side panel; soft deletes show an undo instead of a confirmation
- Übersicht with three key figures, a 12-month chart and clickable open and recent items
- Jahresabschluss as a trail (Prüfen, Abschlusswerte, Finalisieren, Exportieren) with a confirmation
  before closing the year and checks that link to the records to fix
- Motion for the moments that end a task: the flag planted on the summit, the printed receipt filed
  into its month, rolling figures, rows dropping into the Papierkorb; all off under reduced motion
- Windows and Linux icons generated from the B6 Gipfelbuch layers

### Changed

- Rewrote the README for a general audience, including download and installation
  instructions for unsigned builds
- Releases now publish to this repository instead of a separate artifacts repository
- Corrected the documented API key storage mechanism: keys are encrypted with
  Electron `safeStorage`, not stored directly in the macOS Keychain
- Invoice template reads (list/detail) no longer silently rewrite the template file on disk

### Fixed

- The startup check for stray files offered receipts and invoice PDFs of records in the Papierkorb
  for deletion, and deleting was the default button; trashed records now keep their files and
  keeping them is the default
- Personal AHV/IV/EO contributions have their own deductible category (`AHV/IV/EO`), separate
  from non-deductible taxes (`Steuern`); existing books get the new category, and the year-end
  checks flag AHV bookings still in a non-deductible category
- The AHV estimate used a straight line between the scale's ends instead of the official brackets
  of Merkblatt 2.02, ignored the minimum contribution on a loss, and did not add booked AHV
  contributions back to the profit
- Selling an asset booked the gross proceeds as profit; the remaining book value is now written
  off in the sale year, and only the business share of the proceeds is booked as income
- The FAK rate on the year-end AHV tab showed a hundredth of its value
- "Today" was taken from UTC, so entries made after midnight Swiss time defaulted to the day before
- A PDF dropped on the sidebar was never read
- Invoice totals included cancelled invoices
- The asset depreciation schedule shown in the app differed from what was booked, and the year after
  a sale counted the sale year in full
- Selling an asset at CHF 0 booked a CHF 0.00 income, and an asset could be sold twice
- Replacing an imported invoice's PDF could change an invoice in a closed year
- Time entries could be marked billed on an invoice that no longer contained them
- Closing the year now asks for confirmation; deletion times in the Papierkorb were shown in UTC
- Closed years are now fully locked: selling an asset no longer changes an earlier closed year's net
  worth; invoice status changes, generic bookings (private and direct income), asset creation and
  figure edits, and equipment purchases are refused when they would change a closed year; retiring
  an asset bought in a closed year works again

### Removed

- Internal audit, review, and planning documents from `docs/`, and the superseded design reference

## [1.2.3] — 2026-04-26

### Added

- Deletion safeguards for invoices and transactions, with clearer error handling
- Expense and transaction management improvements

## [1.2.2] — 2026-04-20

### Added

- Pagination for invoice and transaction lists

### Changed

- Dashboard polish and startup reliability fixes
- Database schema updates supporting paginated queries
- Release workflow moved to Node.js 24

## [1.2.1] — 2026-04-14

### Changed

- UI consistency pass across buttons and inputs

## [1.2.0] — 2026-04-14

### Added

- Automatic updates via `electron-updater`
- Time tracking
- Invoice templates
- Year-end overview with Formular 14 and AHV calculations

### Changed

- Major UI overhaul

## Earlier

Versions before 1.2.0 were internal development builds and are not documented here.
The project was first released publicly at 1.3.0.

[Unreleased]: https://github.com/leon-dueb/pioneer/compare/v1.3.2...HEAD
[1.3.2]: https://github.com/leon-dueb/pioneer/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/leon-dueb/pioneer/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/leon-dueb/pioneer/compare/v1.2.3...v1.3.0
[1.2.3]: https://github.com/leon-dueb/pioneer/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/leon-dueb/pioneer/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/leon-dueb/pioneer/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/leon-dueb/pioneer/releases/tag/v1.2.0
