# Pioneer refinement — Claude implementation handoff

## Prompt to start the implementation

Copy this into Claude with this repository open:

> Implement the Pioneer refinement described in `docs/CLAUDE-HANDOFF.md`. Read that handoff, the linked design specification and task plan, and the repository instructions before editing. The written scope is accepted; begin with Task 0 and work through the dependency waves. Use a strong lead for design, contracts, financial correctness and integration, with smaller subagents for bounded implementation tasks. Keep progress and verification evidence in the repository. Prepare the three reference screens and obtain my visual approval before propagating the UI; continue independent backend work while awaiting that review. Use synthetic bookkeeping data only. Preserve my Synology folder structure and existing data. Complete the full plan, including migrations, current PDF copying, restoration, reports and native verification; do not stop after cosmetic changes. Do not push, publish, release, send messages or access my real bookkeeping data. Ask only for consequential decisions not already settled in the documents, and explain concrete blockers honestly.

## What we are doing

Pioneer already works, but inconsistent screens, multi-step entry, unclear status changes and PDF handling create friction. Refine it into a quiet, modern macOS-style app for one Swiss sole proprietor with roughly three transactions per month. Preserve the working technology and useful features. Correct the underlying data and financial inconsistencies that prevent the simpler workflows from being reliable.

Leon will implement this with Claude. This handoff commits planning documents only. No application changes, migrations, new tests, reference mockups or validated screenshots have been delivered by the planning session. The written design specifies navigation, tokens, spacing, typography, screen structure, actions and workflow behaviour; it is not a pixel-validated final UI. The implementation lead must turn it into the reference screens before assigning broad UI work.

## Read these files in order

1. Applicable repository `AGENTS.md`/`CLAUDE.md` instructions, including [project conventions](CLAUDE.md).
2. [Product and design specification](superpowers/specs/2026-09-18-pioneer-refinement-design.md): requirements, navigation, visual rules, invoice/import/expense flows, undo, reporting and storage decisions.
3. [Implementation plan](superpowers/plans/2026-09-18-pioneer-refinement.md): Tasks 0–12, files, proposed types, test setup, acceptance checks and dependency waves. This is the execution checklist.
4. [Discovery audit](AUDIT-2026-09-18.md): code evidence, defects and verification limits. Its questions are historical; the specification incorporates Leon’s answers.
5. Existing [specification](SPEC.md), [architecture](ARCHITECTURE.md), [domain context](CONTEXT.md), [schema](DB_SCHEMA.sql) and [release runbook](RELEASE_RUNBOOK.md) for current behaviour. Update them to the delivered implementation in Task 12.

The refinement specification describes intended behaviour; older product documents may describe behaviour being replaced. Verify the current code before changing it. Follow applicable repository instructions; surface actual contradictions rather than silently treating an old tax formula or a proposed API as authoritative. Plan API names and new files are implementation targets, not claims that they already exist.

The audit baseline was commit `6d028d4`, version `1.2.3`. Recheck branch, working tree, package versions and migration version at execution time. Preserve unrelated user changes. Use an isolated development branch following repository conventions; do not create extra checkouts unless isolation needs them. Do not change dependencies merely to match an outdated planning assumption.

## Requirements already settled with Leon

- The main job is creating a Rechnung, copying its actual PDF to send externally, updating it after price changes and recording full payment manually. Copying a pathname is insufficient; copying does not mark an invoice sent.
- Import external PDFs, including Trackable invoices, as income records. No Trackable integration. Preserve original PDF bytes. An open imported invoice becomes paid income only once, on recording payment.
- No bank sync, partial payments, VAT, server, multi-user system or automatic sending. Keep existing time tracking, projects, templates and assets accessible as secondary features.
- Business/private account choices remain simple. Privately paid business expenses and mixed-use percentages must remain visible and correctly reported.
- Show clear paid cash income, paid cash expenses and net flow. Exclude private transfers from business net flow. Do not present that figure as a bank balance or taxable profit.
- Thurgau Einzelunternehmen, no VAT. Keep year-end understandable; verify policy-dependent tax/estimate rules for the relevant year before changing them.
- Keep the Synology Drive folder, hidden `.app` database and visible PDFs. Do not relocate storage. Synced files do not imply simultaneous multi-device editing is supported.
- Neutral dark macOS appearance, no blue-tinted background. Violet is the proposed accent; settle its appearance through the reference-screen review. Preserve saved theme preferences and light/system modes.
- Persistent trash and explicit payment reversal are required. An expiring toast alone is not undo. Paid/closed-period protections belong in the main process, not just disabled buttons.

## Lead responsibilities and subagent use

Keep one accountable lead throughout. Use the strongest available Claude model for the visual direction, shared contracts, migration review, money/report definitions and final integration. Assign capable smaller models to bounded domain or UI work. Use the smallest models only for mechanical changes after a reviewed reference exists. Do not assume particular model names or Codex tools are installed. If subagents or skills are unavailable, execute sequentially with the same review gates.

Use at most three workers alongside the lead, and fewer when dependencies require it. Parallel work is appropriate only when file ownership and contracts are independent. One owner controls database schema/migrations, shared types, preload and shared IPC contracts. Other workers request changes from that owner. One UI owner establishes the shell, tokens and reusable controls before screen workers consume them. Do not let each worker invent its own financial rules, editor components or visual style.

Follow the plan’s waves:

| Wave | Deliverable                                                               | Lead gate                                                               |
| ---- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0    | Task 0: reliable environment, synthetic native preview and test harness   | Record actual baseline results; unblock native execution                |
| 1    | Task 1 storage durability; prepare Task 8 reference designs independently | Review journal preservation and backup strategy; show reference screens |
| 2    | Task 2 schema and shared contracts                                        | Review migration and types before consumers start                       |
| 3    | Tasks 3–5 document, invoice/import and expense services                   | Separate service ownership; serialize shared bridge changes             |
| 4    | Tasks 6–7 persistent recovery, reports and closed-period enforcement      | Integrated financial invariants and historical fixtures pass            |
| 5    | Complete Task 8 shared UI, then Tasks 9–10 income/expense screens         | Leon has approved reference appearance; workers reuse shared components |
| 6    | Tasks 11–12 secondary screens, year-end, integration and documentation    | Native acceptance, migration/rollback rehearsal and independent review  |

Define closed-period guard contracts with Task 2 so service workers share one rule; complete and integrate their implementation with Task 7 before considering financial services finished. Likewise, mocked document services may unblock service tests but cannot satisfy actual PDF-copy acceptance. Task order is a dependency guide, not permission to leave integration gaps.

Give each worker this task brief, filled in explicitly:

```text
Task: [plan task number and bounded outcome]
Read: docs/CLAUDE-HANDOFF.md, relevant spec and plan sections, repository instructions.
Dependencies already ready: [contracts, services, reference UI, verified commits]
Owned files: [exact paths or bounded directory]
Do not edit: [shared files and other workers' files]
Required behaviour and invariants: [specific acceptance criteria]
Tests/checks: [named scenarios and commands]
Use synthetic fixtures only; no live books, sending, publishing or dependency rewrite.
If a shared contract must change, report the requested change to the lead first.
Return: changed files, behaviour delivered, commands and actual results,
remaining limitations and any decisions needed. Do not claim unrun checks passed.
```

The lead inspects every returned diff, verifies relevant evidence and integrates before checking off a task. Use independent review for migration/data loss, stale PDFs, duplicate payments, financial dates, restoration and closed-year bypasses. A review should identify concrete code paths and reproductions; the lead resolves material findings. Commit focused, verified milestones under the user’s execution-session authority; never push or release without separate authorization.

## UI implementation expectations

Use the specification’s tokens, dimensions, navigation and exact action vocabulary. Build `docs/design/pioneer-reference.html` with synthetic overview, selected income with PDF, and one-page expense screens. Include sparse realistic data, a long customer name and a mixed-use expense. Show Leon the actual render at 1200×800 before propagating the design. Backend work can continue independently during visual review. This artifact does not yet exist.

The primary screen structure is:

| Screen          | Information and primary actions                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Übersicht       | Selected-year paid income, paid expenses and net flow; outstanding items, recent activity; direct create/import/expense actions          |
| Einnahmen       | One list for generated/imported income; search/status filters; selected detail and PDF at wide widths; create invoice/import PDF actions |
| Invoice editor  | One page: customer, dates, editable lines and totals; optional details inline; save then obtain the current PDF                          |
| PDF import      | Original preview with a short review form; explicit amount/date/customer and optional payment; duplicate detection and restore path      |
| Ausgaben        | List/detail with shared one-page editor; receipt optional; document date, amount, category, payment state, account and business share    |
| Jahresabschluss | Review completeness, explain cash/tax totals, show closure state, export matching figures; explicit finalize/reopen                      |
| Einstellungen   | Grouped sections from the spec; diagnostics secondary; no large undifferentiated settings page                                           |
| Papierkorb      | Persistent deleted records with clear restore action and actionable conflict explanation                                                 |

Every affected screen needs coherent empty, loading, saving, error and success states. Disable duplicate submissions while saving, preserve input on errors, associate validation with the field and use explicit unsaved-change handling when leaving an edited form. Destructive actions and reversals explain their actual effect. Status badges are information; use explicit contextual commands to change state. Restore navigation/filter/selection context after editing.

Use one shared control vocabulary and reusable income/expense editors across all entry points. Check keyboard focus, labels, long text, 1024×700 and 1440×900 layouts, and light/system themes. Monetary alignment uses tabular numerals. Do not spend the first milestone restyling every secondary screen while invoice/PDF behaviour remains broken.

## Verification and known uncertainties

The previous audit did not finish a full typecheck, build or lint run; the attempted isolated Electron launch exited before a window appeared. There is no green native baseline or visual approval to inherit. Task 0 must diagnose and record these honestly. Do not run the normal app against Leon’s configured books to obtain screenshots. Establish a synthetic profile before stores or folder settings load.

The highest-priority evidence is specified in the plan:

- Fresh and legacy databases open safely; committed WAL data survives a crash; backup and rollback preserve a coherent folder.
- A CHF 100 invoice copied as a real file becomes CHF 150 after an edit, including preview and subsequent pasted/exported PDF. Test Finder and an unsent attachment draft; send nothing. A failed regeneration retains the prior file but prevents sharing it as current.
- Imported PDF bytes stay unchanged; repeated import/payment cannot duplicate income. Deletion and restoration work after restart, including linked records.
- Private/mixed expenses, payment dates and December/January cases produce expected distinct cash and tax figures. UI/PDF/Excel consume the same report payload; frozen years remain stable.
- Generated invoices retain a valid QR payment section. Missing QR prerequisites are visible validation failures, not silent QR omission.
- Native clipboard capability must be proven on the installed Electron version. If blocked, report evidence and options; a path-only fallback does not complete the requirement.
- Verify AHV/Thurgau policy against current primary sources for the report year. Do not copy unverified legacy formulas or fabricate unsupported-year estimates.

Run focused behavioural tests first, then the integrated test suite, typecheck, build and relevant lint checks. The plan introduces the test harness; `npm test` must not be described as existing before Task 0 implements it. Record commands, exit results, screenshots and limitations in `docs/verification/pioneer-refinement.md`, alongside the checked plan. Avoid irrelevant formatting cleanup or tests that merely mirror CSS implementation.

## Completion and communication

Do not reopen the original discovery questionnaire. Make routine implementation decisions within this scope and record consequential choices. Ask Leon if a real code contract contradicts the plan, a native requirement cannot be satisfied, or an unresolved financial policy changes the result. Explain the evidence and a concrete recommendation. Visual review is required because the written direction has not yet been rendered, not because the product scope needs approval again.

Keep the task checklist and evidence current so another session can resume without reconstructing the conversation. At each milestone report the user-visible result, checks actually run and outstanding blockers. At completion provide a local build, reference/native screenshots, migration and rollback evidence, updated project documentation and the independent review outcome. All acceptance-matrix rows must be satisfied or explicitly reported as incomplete. Do not call the project finished while PDF copying, persistent restore, financial consistency or safe migration remains unverified.
