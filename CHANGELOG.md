# Changelog

All notable changes to Pioneer are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
- Redesigned interface (one-page invoice editor, PDF-import flow, one-page expense editor and
  private-entry form, a rebuilt dashboard/year-end/settings, the new trash screen) built on a
  shared design system (tokens, page/list/detail primitives) derived from an approved reference
  mockup, with an accessibility pass (dialog focus handling, label association, live-region
  correctness, readable text on accent/danger backgrounds in both themes)

### Changed

- Rewrote the README for a general audience, including download and installation
  instructions for unsigned builds
- Releases now publish to this repository instead of a separate artifacts repository
- Corrected the documented API key storage mechanism: keys are encrypted with
  Electron `safeStorage`, not stored directly in the macOS Keychain
- Invoice template reads (list/detail) no longer silently rewrite the template file on disk

### Removed

- Internal audit, review, and planning documents from `docs/`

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

[Unreleased]: https://github.com/leon-dueb/pioneer/compare/v1.2.3...HEAD
[1.2.3]: https://github.com/leon-dueb/pioneer/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/leon-dueb/pioneer/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/leon-dueb/pioneer/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/leon-dueb/pioneer/releases/tag/v1.2.0
