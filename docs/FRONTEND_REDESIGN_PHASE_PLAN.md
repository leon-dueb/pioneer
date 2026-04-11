# Frontend Redesign Phase Plan

## Scope
Major UX redesign within current architecture (target 1-2 weeks), German-first copy, Swiss-professional style, comfortable density.

## Working Mode
- Implement phase-by-phase.
- After each phase: stop and request explicit confirmation.
- Keep backend/data model unchanged unless a blocker appears.

## Phase 1: IA + Dashboard Action Hierarchy
Goal: Make top actions instantly discoverable and remove first-screen confusion.
- Standardize page header pattern (title, short context, main action area).
- Dashboard shows two dominant actions: `Neue Rechnung` and `Beleg/PDF Import`.
- Improve navigation wording and visual emphasis for current context.
- Deliverable: Updated shell/navigation/dashboard UX.
- Exit criteria:
  - User can identify primary actions in < 3 seconds.
  - German labels are consistent in modified areas.

## Phase 2: Rechnung Flow Redesign
Goal: Make Rechnung creation and status updates fast and obvious.
- Move create flow toward dedicated full-page step structure.
- Keep existing validation/business logic; redesign interaction layer.
- Add one-click list actions: `Gesendet -> Bezahlt`, `PDF anzeigen`.
- Add default presets: `Offen`, `Ueberfaellig`.
- Deliverable: New Rechnung create/edit/list interaction model.
- Exit criteria:
  - Create flow feels linear and low-friction.
  - Status update from list works without opening full edit flow.

## Phase 3: PDF Import + OCR Trust UX
Goal: Make OCR understandable and trustworthy before save.
- Inline PDF preview in the relevant transaction/import flow.
- Per-field OCR confidence indicator (Ampel: gruen/gelb/rot).
- Clear file path and filename visibility before/after save.
- Deliverable: Import/review flow with explicit confidence and confirmation.
- Exit criteria:
  - User can verify source PDF and OCR values in one place.

## Phase 4: Lists, Tags, and Actions
Goal: Reduce clunkiness in daily list work.
- Unified search + filters bar pattern.
- Larger row action targets and clearer status chips/tags.
- Better empty/loading/no-results states with actionable next step.
- Deliverable: Upgraded data table interactions in primary views.
- Exit criteria:
  - List operations need fewer clicks and less hunting.

## Phase 5: Kunden/Projekte UX
Goal: Remove friction in entity management and linking to Rechnungen.
- Improve search quality and discoverability.
- Speed up edit actions and simplify form grouping.
- Clarify Kunde <-> Rechnung relationship cues.
- Deliverable: Customers/Projects flow with faster edit/search.
- Exit criteria:
  - Users can find/edit customers quickly and understand linkage.

## Phase 6: Einstellungen + Backup Clarity
Goal: Replace technical ambiguity with guided confidence.
- Show connection health prominently (verbunden/getrennt).
- Show backup health (last success + recommendation).
- Add stronger warning patterns for risky actions.
- Deliverable: Settings UX with health/status-first structure.
- Exit criteria:
  - User can assess app safety state at a glance.

## Phase 7: Polish + Quality Gate
Goal: Final consistency, accessibility, and regression check.
- Consistent spacing/hierarchy across touched screens.
- Focus visibility and keyboard flow checks.
- Smoke test key workflows and type/lint checks.
- Deliverable: Stable, cohesive UX package.
- Exit criteria:
  - No major visual inconsistency in touched areas.
  - Primary workflows pass manual smoke tests.

## Confirmation Gates
- Gate A: After Phase 1
- Gate B: After Phase 2
- Gate C: After Phase 3
- Gate D: After Phase 4
- Gate E: After Phase 5
- Gate F: After Phase 6
- Final sign-off: After Phase 7

## Potential Blockers To Ask Immediately
- Final copy wording for top nav/action labels if conflicts appear.
- Any hard requirement on keeping existing modal-only Rechnung flow in parallel.
- Any no-go changes for Dashboard layout/metric cards.
