# GitHub Release Setup

This document describes the GitHub-side setup for Pioneer updates.

## Repositories

- Private source repository: `l3on-du38/pioneer`
- Public artifacts repository: `l3on-du38/pioneer-updates`

The public repository stores only release binaries and update metadata.

## Create the Public Artifacts Repository

1. Create a new public repository named `pioneer-updates` under the same GitHub account.
2. Do not add application source files to that repository.
3. Optionally add a short README that states it only contains release artifacts.
4. Enable GitHub Releases in the repository.

## Required Secrets in the Private Repo

Set these secrets in the private source repository:

- `GH_TOKEN`
- `CSC_LINK`
- `CSC_KEY_PASSWORD`
- `APPLE_ID`
- `APPLE_APP_SPECIFIC_PASSWORD`
- `APPLE_TEAM_ID`

## Recommended Secret Handling

- `GH_TOKEN` should have write access to the public artifacts repository.
- Keep the Apple credentials limited to release automation.
- Rotate signing credentials if the CI runner or token is replaced.

## Release Workflow

1. Merge the release-ready code into the private source repository.
2. Bump the app version.
3. Create a tag like `v1.2.3` on the release commit.
4. Push the tag to GitHub.
5. GitHub Actions builds signed macOS and Windows artifacts.
6. electron-builder publishes the release assets and update metadata to `l3on-du38/pioneer-updates`.

## Branch and Tag Policy

- Keep `main` as the production branch.
- Use manual version tags for releases.
- Do not publish directly from feature branches.

## Verification After First Release

- Confirm the public repository has the release assets.
- Confirm the app can detect the version from the public repository.
- Confirm the menu action `Nach Updates suchen` opens the update panel and starts a check.
- Confirm the update downloads silently and installs after restart.
