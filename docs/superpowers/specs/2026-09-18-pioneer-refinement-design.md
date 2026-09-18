# Pioneer refinement: product and design specification

Status: written scope accepted for the Claude implementation handoff on 18 September 2026. Product requirements, workflows and design rules are specified below. Reference mockups, exact rendered appearance and native acceptance remain implementation checkpoints; violet is still subject to visual approval. No application code was changed in the planning session.

## Purpose and boundaries

Pioneer is Leon's personal, low-volume bookkeeping app for a Thurgau Einzelunternehmen without VAT. Approximately three items per month means immediate clarity matters more than bulk processing, elaborate dashboards or automation.

The core loop is: create or import a customer invoice, obtain the correct PDF, send it outside Pioneer, record full payment manually, and review income/expenses for the year. Trackable PDFs are imported as files; no Trackable connector is needed. Expenses may be paid from the business or private account. Preserve the local Synology Drive folder, its hidden `.app` directory and visible PDFs.

Keep Electron 39, Vue 3, TypeScript, Tailwind v4, better-sqlite3 and the two existing PDF pipelines. Node.js >=24 remains the development requirement. No framework rewrite, server, user accounts, bank sync, partial-payment system, VAT subsystem, mail integration or multi-user editing.

Keep existing time tracking, projects, templates and assets accessible; their usage was not explicitly ruled out. Make them secondary rather than delete their data or functionality. Broader enhancements to those features are deferred. Public-release polish is secondary to Leon's own daily use.

## Navigation and language

Primary sidebar: **Übersicht**, **Einnahmen**, **Ausgaben**, **Jahresabschluss**. Display the active year above these links; show data-bearing years and allow an explicit new year. Do not limit history to current year ±2.

Secondary group, **Weitere**: **Kunden**, **Anlagen**, **Zeiterfassung**, **Buchungsjournal**. Templates are available within Einnahmen; projects and categories live in Settings. Put **Papierkorb** and **Einstellungen** at the bottom. Preserve old routes with redirects; keep the journal as a full record view.

Settings sections: **Firma & Zahlungsangaben**, **Kategorien & Projekte**, **Darstellung**, **Belegerkennung**, **Daten & Sicherung**, **Über Pioneer**. Accounts remain the two familiar business/private choices. Technical database diagnostics are expandable under Daten & Sicherung. No elaborate account management.

Use Swiss German spelling with `ss`, sentence case and exact action names. Use “Rechnung”, “Einnahme”, “Ausgabe”, “Zahlung erfassen”, “Zahlung rückgängig machen”, “PDF kopieren” and “Wiederherstellen”. Never label a draft invoice as a completed booking. “PDF kopieren” means the file, not its pathname or an image of a page.

## Visual direction

Neutral macOS-inspired dark mode; backgrounds have equal RGB channels, never a blue tint. Use a local system font stack: `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`. There is no need to download fonts. Use tabular numerals for money, not monospace for all labels.

Proposed dark tokens: canvas `#1C1C1C`, sidebar/surface `#242424`, raised surface `#2C2C2C`, border `#414141`, primary text `#F5F5F5`, secondary text `#B8B8B8`, accent/link `#B7A0FF`, primary-button background `#7652CF` with white text. Reserve green/red/amber for semantic states. Verify actual contrast before approval. Violet is the proposed accent from the earlier discussion, not a separately confirmed preference.

Retain light/system theme options and existing saved theme preference. Make dark the default only for new settings, without silently replacing a saved preference. Light mode uses neutral whites/greys and the same violet family. Build both from one token set.

Use 14px body, 12px secondary text, 24px page headings; 4/8/12/16/24px spacing; 8px control and 12px panel radii; 36px regular controls and at least 32px row actions. Single quiet surface for content, dividers to organise rows, no decorative gradients, repeated summary cards or animated rolling amounts. Shadows only for floating surfaces. Visible focus and reduced-motion support are required.

Target 1200×800 and 1440×900 first, with usable layout down to 1024×700. Lists remain visible beside a selected detail when space permits; narrower views use a full detail page with an explicit back button, not a large overlay hiding the list. Save/filter/selection state survives returning from an editor. Native window traffic lights and draggable regions must not overlap interactive controls.

```text
Pioneer        2026 ▾   Einnahmen       [PDF hinzufügen] [Rechnung erstellen]
Übersicht               Alle   Offen   Bezahlt   Entwürfe       Suchen …
Einnahmen               Kunde / Beschreibung    Datum    Betrag   Status
Ausgaben               Musterkunde · Gestaltung  18.09.   360.00   Offen
Jahresabschluss         ------------------------------------------------
                       Selected record details + PDF preview
Weitere ▸              [PDF kopieren] [Zahlung erfassen] [Bearbeiten] […]

Papierkorb
Einstellungen
```

## Core workflows

### Create, edit and share a Pioneer invoice

One editor contains customer, date/due date, description and line items; optional template, project and notes expand in place. Customer creation is inline. Never preselect an arbitrary customer. Preserve custom due dates. Allow zero-price informational lines but require a positive invoice total before payment. Negative lines/credit-note accounting are outside this iteration.

Save the invoice and lines atomically. Drafts may be incomplete, but copying/exporting a generated QR invoice must identify missing company/IBAN/customer fields before failing. The screen must never say the QR invoice is ready if the QR section was silently omitted.

Primary document actions: **PDF kopieren**, **PDF öffnen**, **Im Finder anzeigen**, **Speichern unter…**. Generated PDFs remain white, printable documents irrespective of app theme. Keep the current layout initially; improve only defects, line overflow and QR readiness. Sending happens in Leon's existing email/chat app. “Als versendet markieren” is a separate local action; copying never marks something sent automatically.

Editing an unpaid generated invoice's price/items saves changes and refreshes the PDF automatically. Copy/open/export waits for the current revision. If generation fails, the invoice remains saved with “PDF konnte nicht aktualisiert werden” and a retry action; the previous PDF is retained but cannot be presented as current. Refresh the inline preview even when the invoice ID does not change.

Keep one current PDF at its familiar visible path. Preserve replaced revisions under `.app/history/invoices/<id>/`; do not expose a revision-management UI in this release. A paid invoice's amounts cannot change until its payment is explicitly reversed. Finalised-period changes require reopening that year.

### Import income from a PDF

Drop a PDF onto Einnahmen or choose **PDF hinzufügen**. Show the original document beside a short form: customer/name, description, document date, amount CHF, and **Noch offen / Bereits bezahlt**. If paid, show payment date and business/private account. OCR is optional and requires the existing configured provider; manual entry always works. Never transmit a file simply because it was dropped.

Use the existing invoices/payment model with `source: 'generated' | 'imported'`. Imported invoices retain original bytes and external reference, have no generated line items, and are never passed to the QR generator. A customer can be added by name only for imported invoices; no address requirement. Retain the current customer foreign key rather than rebuilding the schema to allow null customers.

Assign imports an internal `IMP-<year>-<sequence>` number without consuming Pioneer `INV` numbers. Store the external invoice number separately. This supports an unpaid imported invoice and subsequent payment without creating a second income record. Imported unpaid documents start as `sent` internally (already issued), displayed as “Offen”. A paid import creates its linked income transaction in the same DB transaction.

Imported originals are not editable by Pioneer. Amount/document corrections use **PDF ersetzen**, preserving the previous original; metadata-only notes/date/account corrections must not imply that the PDF was changed. At replacement, explicitly review amount/reference/date rather than silently carry the old values. Foreign-currency PDFs require a manually confirmed CHF amount; no automatic exchange rates. Detect identical file hashes and open the existing record instead of creating duplicate income; offer restore for a matching deleted record.

### Record an expense

One screen, optional receipt preview, description, amount CHF, document date, category and **Noch offen / Bereits bezahlt**. A paid expense captures payment date and a business/private toggle. Keep **Geschäftlicher Anteil** visible as a compact 100% control because mixed use affects later summaries; optional project/notes expand in place. Category changes use one consistent deduction rule across all entry points.

Support unpaid bills with optional due date. **Zahlung erfassen** defaults to today and the business account; QR payment is made in the bank app. Pioneer records the result and never initiates the bank payment. Overdue is derived from due date, not another manual status. No partial-payment UI. Save historical null status as paid, never reinterpret it as unpaid.

An equipment purchase can be recorded as an asset through the expense editor's optional **Als Anlage erfassen**. Create the linked capital-expenditure entry and asset together; do not also deduct it as an ordinary expense. Preserve a separate historical-asset entry option that does not fabricate a new cash movement.

### Undo and restore

Deletion moves an item into **Papierkorb**, with an immediate **Rückgängig** toast and persistent restore after restart. Keep PDFs on disk. No permanent-delete UI or automatic purge in this release. Restoring an invoice restores only the children removed by that deletion, never previously deleted lines.

Make “Zahlung rückgängig machen” an explicit action, not a status-select side effect. Undoing payment returns the invoice/bill to open and removes the associated cash effect. Do not automatically undo payment when deleting a paid invoice: require payment reversal first. Cancelling an unpaid invoice is reversible through “Storno aufheben”.

Restore checks conflicts, dependent records and finalised years before changing anything. If the action cannot be restored safely, leave it unchanged and explain the blocker. Ctrl/Cmd+Z inside text fields retains native text editing; this release does not implement a general application-wide undo stack. Arbitrary edit-history rollback is outside scope.

## Financial definitions and year-end

Overview shows **Einnahmen bezahlt**, **Ausgaben bezahlt**, **Netto-Geldfluss** and a compact **Offen** list. Use payment date for paid figures. Income is received business income; expenses include paid expense and capital-expenditure records at full recorded amounts. Net cash flow = those paid income amounts minus those paid outflow amounts. Include business expenses paid privately; the account toggle records how they were financed. Exclude explicit private deposits/withdrawals from this business-activity summary, and show them separately in the journal/private-account detail. Label the summary “Erfasste Geschäftsvorgänge, beide Konten” so it is not mistaken for the business bank balance.

A mixed-use purchase's full payment belongs in the cash-flow view; its business-use portion and depreciation belong in the annual business/tax calculation. Do not call cash flow taxable profit. Do not show calculated “Kontostände” without real opening balances/reconciliation; no bank-balance feature is added. Retain manual bank balance at year-end.

One calculation service supplies overview, year-end UI, PDF and Excel, with different named projections for their different purposes. Convert input amounts to integer Rappen for additions, round per line for business-use calculations, and round form totals only at the display/export boundary. Keep persisted legacy amounts compatible; do not silently revalue history.

Year-end becomes **Prüfen → Zusammenfassung → Exportieren**, with missing receipt warnings that do not prohibit legitimate no-receipt entries. Show cash figures, business/tax figures, private contributions and assets clearly. Preserve Thurgau output and current PDF/Excel formats initially. Finalisation stores a versioned immutable report payload, and exports reproduce that payload. Explicit reopening allows corrections and refinalisation; keep the previous payload as an archived version.

Ordinary transaction edits, deletes, restores, asset changes and backdated payments must respect affected closed years. Paying a December invoice in January must leave the closed December receivable unchanged and add January cash flow. Do not block legitimate later-year payments merely because the document date is in a closed year.

Legacy finalised snapshots lack full report contents: preserve them and their exports, mark them as “Alter Abschluss – nicht vollständig eingefroren”, and require explicit review/refinalisation to produce the new immutable payload. Never imply that a migration reconstructed the originally filed report.

Keep AHV estimates secondary and explicitly approximate. Correct verified calculation defects using year-specific authoritative tables; do not broaden tax features. Unverified years must not silently reuse current rates. Resolve the documented sale-year depreciation contradiction against Thurgau guidance before changing the policy. Correct UI/export disagreement without treating existing repository formulas as legal authority.

## Storage and architecture

Maintain `<folder>/.app/accounting.db`, existing settings/categories/projects and visible `<year>/INV`, `REC`, `AST` directories. Add only hidden history/staging/trash metadata where needed. Do not relocate the live database out of Leon's folder or claim Synology provides multi-writer database safety. Preserve SQLite journals for recovery. Use a single application instance and supported SQLite backup/checkpoint operations; synced storage is not a reason to delete the WAL.

One sequential owner changes migrations, shared types, IPC bridge and financial contracts. UI agents consume those contracts. Main-process services own validation, amounts, payments, invoice saves, file generation and restoration. Views no longer coordinate several independently committed writes. Retain the current domain IPC organisation; extract only services required by these workflows.

Proposed schema additions: invoice source/external reference/file hash/content revision/PDF revision; transaction document date/due date with existing `date` kept as effective payment/bookkeeping date; deletion-group metadata; versioned annual report payloads. Preserve original dates during migration and explicitly label legacy paid dates inferred from the old single date.

No SQLite transaction can atomically commit a filesystem rename. Stage documents, preserve the old file, commit revision state, then promote the staged file and mark that revision ready. A persisted pending revision can recover on restart. Never share stale files or discard old bytes on a failed write. Generated invoice metadata and lines remain a single DB transaction independent of rendering.

## Review gates

1. Written scope accepted for handoff. Claude reads the accompanying implementation plan and handoff before starting; do not repeat discovery questions already answered.
2. The Claude lead prepares actual overview, income and expense mockups using synthetic data and obtains Leon’s visual approval before smaller-model agents propagate the design. Dark mode at 1200×800 is the primary acceptance surface.
3. Lead reviews migration and financial regression evidence; no tests touch the real bookkeeping folder.
4. Native acceptance proves PDF copy/paste, updated prices, import, payment reversal, delete/restore after restart and year-end output agreement.

No automatic sending, public release, push or deployment is included. No new clarification is required to write the plan; the mockup review will settle visual preference and the native PDF-copy check will establish the supported paste targets.
