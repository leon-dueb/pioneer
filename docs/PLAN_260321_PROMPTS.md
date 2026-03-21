## Pioneer v1 Audit Closure: Chat-by-Chat Prompts

Use one section per new AI chat. Each prompt is intentionally scoped so work stays focused and reviewable.

## Chat 1: Release Blockers and Baseline

### Prompt
You are working on Pioneer v1 audit closure.

Before making changes, read and follow these documents:
- docs/audit/SECURITY_AUDIT.md
- docs/audit/BACKEND_AUDIT.md
- docs/audit/DATABASE_AUDIT.md
- docs/audit/IMPLEMENTATION_SEQUENCE.md
- docs/PLAN_260321.md

Scope for this chat only:
1. Fix the TypeScript blocker in src/renderer/src/composables/useAppBootstrap.ts so npm run typecheck passes.
2. Add missing year validation in:
- src/main/ipc/year-end.ts
- src/main/ipc/exports.ts
3. Run npm run typecheck and report the result.

Rules:
- Do not implement other audit items in this chat.
- If any requirement is ambiguous or conflicts with current code, ask me before proceeding.
- Keep changes minimal and focused on this scope.

Output format at the end:
1. Changed files.
2. What was fixed and why.
3. Command results.
4. Open questions or blockers for next chat.

## Chat 2: Security Closure and Input Hardening

### Prompt
Continue Pioneer v1 audit closure.

Before making changes, read and follow these documents:
- docs/audit/SECURITY_AUDIT.md
- docs/audit/DATABASE_AUDIT.md
- docs/audit/BACKEND_AUDIT.md
- docs/PLAN_260321.md

Scope for this chat only:
1. Remove preload fallback exposure in src/preload/index.ts so APIs are only exposed with context isolation.
2. Add path containment validation for PDF preview flow in src/main/ipc/invoices.ts.
3. Add strict positive numeric validation in src/main/ipc/invoice-items.ts:
- quantity must be greater than 0
- unit_price must be greater than 0
- enforce on create and update
4. Add ZIP validation in src/main/ipc/customers.ts with this policy:
- CH: exactly 4 numeric digits
- non-CH: preserve current behavior unless invalid type/value shape
5. Run npm run typecheck.

Rules:
- Keep behavior unchanged except for security and validation hardening.
- If ZIP edge cases are unclear, ask me with options before finalizing.
- Keep changes minimal and clearly documented.

Output format at the end:
1. Changed files.
2. Validation matrix of new checks.
3. Command results.
4. Remaining risks for next chat.

## Chat 3: Consistency Cleanup and Legacy Removal

### Prompt
Continue Pioneer v1 audit closure with consistency cleanup.

Before making changes, read and follow these documents:
- docs/audit/FRONTEND_AUDIT.md
- docs/audit/BACKEND_AUDIT.md
- docs/audit/IMPLEMENTATION_SEQUENCE.md
- docs/PLAN_260321.md

Scope for this chat only:
1. Enforce OCR file-path policy in src/main/ipc/ocr.ts.
- Preferred: restrict to accounting-folder trust boundary.
- If this breaks an important import workflow, stop and ask me before choosing a fallback.
2. Remove or archive legacy year-end implementation in src/renderer/src/views/YearEnd.vue.
3. Ensure active routing remains on src/renderer/src/views/year-end/YearEndPage.vue.
4. Remove any active references to legacy year-end component.
5. Run npm run typecheck.

Rules:
- Do not redesign UI in this chat.
- If deleting the legacy file has tooling or documentation side effects, ask me and propose archive vs delete.

Output format at the end:
1. Changed files.
2. Removed references.
3. Routing/behavior confirmation.
4. Follow-ups for next chat.

## Chat 4: Verification and Regression Net

### Prompt
Run a verification pass for Pioneer v1 audit closure.

Before making changes, read and follow these documents:
- docs/audit/SECURITY_AUDIT.md
- docs/audit/DATABASE_AUDIT.md
- docs/audit/BACKEND_AUDIT.md
- docs/PLAN_260321.md

Scope for this chat only:
1. Add or execute targeted checks for:
- invalid year rejection
- path traversal rejection
- invoice item numeric validation
- ZIP validation behavior
2. Run available project checks:
- npm run typecheck
- existing lint/test commands if configured
3. Execute and document a manual workflow checklist:
- invoice lifecycle (draft -> sent -> paid -> undo)
- asset sell flow and depreciation consistency
- year-end finalize/unfinalize and PDF/Excel export
- startup/bootstrap with missing or invalid accounting folder

Rules:
- If automated tests are limited, provide reproducible manual steps and observed outcomes.
- Ask me if test data assumptions are needed.

Output format at the end:
1. Test evidence.
2. Pass/fail table.
3. Residual risks and confidence level.

## Chat 5: Release Readiness and Evidence Pack

### Prompt
Finalize Pioneer v1 release-readiness package.

Before making changes, read and follow these documents:
- docs/audit/SECURITY_AUDIT.md
- docs/audit/BACKEND_AUDIT.md
- docs/audit/FRONTEND_AUDIT.md
- docs/audit/IMPLEMENTATION_SEQUENCE.md
- docs/PLAN_260321.md

Scope for this chat only:
1. Review final codebase state against audit findings and classify each item:
- done
- partially done
- not done
2. Validate release hardening and packaging behavior in:
- electron-builder.yml
- src/main/index.ts
3. Create a release checklist markdown file in docs with:
- critical feature checks
- security checks
- validation checks
- known limitations
- go/no-go recommendation

Rules:
- If unresolved items remain, ask me whether they are acceptable known risks or release blockers.
- Keep the final report concise and evidence-based.

Output format at the end:
1. Audit closure summary.
2. Release checklist file path.
3. Explicit go/no-go recommendation and rationale.
