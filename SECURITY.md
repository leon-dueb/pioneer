# Security Policy

## Reporting a vulnerability

Please report security issues privately rather than opening a public issue.

Use GitHub's [private vulnerability reporting](https://github.com/leon-dueb/pioneer/security/advisories/new),
or email **leon@duebendorfer.ch**.

Include what you found, how to reproduce it, and what an attacker could do with
it. I'll acknowledge within a few days. This is a solo project, so please be
patient with fix timelines.

## Threat model

Pioneer is a **local desktop application**. There is no server, no user account,
and no cloud storage. Your accounting data never leaves your machine unless you
explicitly export it.

That shapes what a vulnerability means here. The realistic risks are:

- **Malicious input files.** Pioneer parses PDFs and images that you import as
  receipts. A crafted file that achieves code execution or escapes the sandbox
  would be serious.
- **IPC surface.** The renderer reaches the filesystem and database only through
  the preload bridge. A path-traversal or injection flaw that lets renderer code
  reach arbitrary files or run arbitrary SQL would be serious.
- **Secret handling.** The optional Google Gemini API key is encrypted with
  Electron's `safeStorage` and written to `<accounting-folder>/.app/secrets/`.
  On macOS the encryption key is protected by the system Keychain. A flaw that
  exposes the key in plaintext would be serious.
- **Update integrity.** Updates are delivered through `electron-updater` from
  this repository's GitHub Releases.

Out of scope: anything requiring an attacker to already have full access to your
user account or an unlocked machine. If someone can read your home directory,
they can read your accounting database, and no application-level control changes
that.

## A note on unsigned builds

Released binaries are **not code-signed or notarized**, because the required
Apple and Windows certificates are an ongoing cost this project doesn't carry.

Practically, this means:

- macOS Gatekeeper and Windows SmartScreen will warn you on first launch
- The operating system cannot verify for you that a download is genuine

If that matters for your situation, build from source instead:

```bash
npm install && npm run build:mac   # or build:win
```

## Data sent externally

One feature, and only one, sends data off your machine: **receipt OCR**. When you
import a receipt or invoice with OCR enabled, the document image is sent to
Google's Gemini API for text extraction, using an API key you supply yourself.

OCR is entirely optional. Without a key configured, the feature is unavailable
and Pioneer makes no outbound network requests other than checking this
repository for application updates.
