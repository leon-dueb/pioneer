# Update Distribution

Pioneer uses Electron in-app updates so users do not replace the `.app` bundle manually.

## Distribution Model

- Source code stays in the private Pioneer repository.
- Release artifacts are published to a separate public GitHub repository: `l3on-du38/pioneer-updates`.
- The public repository contains only binaries and update metadata, not source code.

## Update Behavior

- The app checks for updates silently.
- New updates download in the background.
- Users can restart to install the downloaded update.
- The app menu includes a manual `Nach Updates suchen` action.
- Settings contains a dedicated `Updates` tab with current version, latest version, last check time, and install controls.

## Release Flow

1. Increase the app version.
2. Create a release tag such as `v1.2.3`.
3. GitHub Actions builds signed macOS and Windows artifacts.
4. The workflow publishes the artifacts and update metadata to the public artifacts repository.
5. The app receives the update through `electron-updater`.

## Required Secrets

- `GH_TOKEN`: token with write access to the public artifacts repository.
- `CSC_LINK`: code-signing certificate for app signing.
- `CSC_KEY_PASSWORD`: certificate password.
- `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`: macOS notarization credentials.

## Operational Rules

- Stable channel only for now.
- Manual tag releases only.
- No automated downgrades; fix broken releases with a higher patch version.
- Keep the public artifacts repo free of source code.