# Release Runbook

## Scope

This runbook covers the production update flow for Pioneer using a private source repository and a public artifacts repository.

## Preconditions

- App version has been bumped.
- GitHub release target exists: `l3on-du38/pioneer-updates`.
- `GH_TOKEN` secret is configured in GitHub Actions.
- The workflow is set for unsigned builds (users will see "unverified publisher" warning on first run).

## Release Steps

1. Create a version bump commit.
2. Create a tag such as `v1.2.3` on the release commit.
3. Push the tag to the private source repository.
4. GitHub Actions builds macOS and Windows artifacts.
5. electron-builder publishes artifacts and update metadata to the public artifacts repository.
6. Verify the release assets in the public repository.
7. Open the app and confirm the Updates tab can detect the new version.

## Verification Checklist

- `currentVersion` matches the installed build.
- Manual `Nach Updates suchen` menu action opens the Updates tab and starts a check.
- Silent background download completes.
- The app shows `Update bereit` when the package is downloaded.
- `Neu starten und installieren` restarts and applies the update.

## Rollback Policy

- Do not publish a lower version to fix a bad release.
- Publish a higher patch version with the fix instead.
- If a release is broken, freeze further announcements until the hotfix is ready.

## Secrets

- `GH_TOKEN` (only required secret)
