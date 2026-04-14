# AI Update Guide

Use this guide when changing the update system.

## Where Things Live

- Main updater logic: `src/main/lib/updater.ts`
- IPC bridge: `src/main/ipc/updater.ts`
- Renderer bridge: `src/preload/index.ts` and `src/preload/index.d.ts`
- UI: `src/renderer/src/views/Settings.vue`
- Update distribution notes: `docs/UPDATE_DISTRIBUTION.md`
- Release runbook: `docs/RELEASE_RUNBOOK.md`

## Current Contract

- Private source repository stays private.
- Public update artifacts live in `l3on-du38/pioneer-updates`.
- Release channel is stable only.
- Releases are tag-driven and use `vX.Y.Z` tags.
- The app silently downloads updates and installs on restart.

## Do Not Change Without Intent

- Do not switch to a public source repo model.
- Do not enable downgrade-based rollback.
- Do not add a beta channel unless the release process and support policy are updated first.
- Do not remove signing or notarization from the production release path.

## Release Behavior

- The app menu has a `Nach Updates suchen` action.
- The Settings page has an `Updates` tab with current version, latest version, and restart/install controls.
- `electron-updater` is the runtime mechanism.
