# Release Runbook

## Scope

Releases are built by GitHub Actions and published to this repository's Releases
page. Builds are unsigned — see the note at the bottom.

## Preconditions

- `main` is green: `npm run typecheck && npm run lint`
- Version bumped in `package.json`
- `CHANGELOG.md` updated with the new version

No secrets need configuring. The workflow uses the built-in `GITHUB_TOKEN`.

## Release steps

1. Bump the version in `package.json` and move the `Unreleased` changelog entries
   under the new version heading.
2. Commit: `chore: release vX.Y.Z`
3. Tag and push:

   ```bash
   git tag vX.Y.Z
   git push origin main --tags
   ```

4. GitHub Actions builds macOS (`.dmg`) and Windows (`.exe`) artifacts and
   publishes them, along with the update metadata, to the Releases page.
5. Verify both assets are attached to the release.
6. Edit the release notes: paste the changelog section, and **repeat the
   installation instructions for unsigned builds**. Most first-time downloaders
   hit Gatekeeper or SmartScreen and will not go looking for the explanation.

## Verification checklist

- Both `.dmg` and `.exe` are attached to the release
- `latest-mac.yml` and `latest.yml` are present — the auto-updater needs these
- Installed app reports the new version
- The previous version finds the release on launch (or via `Nach Updates suchen`)
- macOS: the sidebar shows `Update`, and `Herunterladen` opens the release page. Unsigned Mac
  builds cannot replace themselves, so the user installs the new `.dmg` by hand
- Windows: the background download completes, the app shows `Bereit zum Neustart`, and
  `Neu starten und installieren` restarts and applies the update
- Launch the downloaded Mac app once: an ad-hoc build that is missing the
  `disable-library-validation` entitlement quits at once with a dyld "different Team IDs" error

For any release that changes something user-visible, also download the `.dmg` on
a machine that has never run Pioneer and follow the README instructions verbatim.
An unsigned Electron app fails on a clean machine in ways a development machine
never shows.

## Rollback policy

Never publish a lower version to fix a bad release — the auto-updater will not
move users backwards. Publish a higher patch version with the fix.

If a release is broken, delete the release assets to stop new downloads and hold
any announcement until the hotfix is out.

## Note on unsigned builds

Builds are not code-signed or notarized (`notarize: false` in
`electron-builder.yml`). Users see a Gatekeeper warning on macOS and a SmartScreen
warning on Windows.

Enabling signing later means an Apple Developer account and a Windows code
signing certificate, then adding `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`,
`APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` as repository secrets and
flipping `notarize` to `true`.
