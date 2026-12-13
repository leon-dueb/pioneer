# Pioneer

**Accounting for Swiss sole proprietorships. Local, free, and yours.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/leon-dueb/pioneer)](https://github.com/leon-dueb/pioneer/releases/latest)
![Platform: macOS | Windows](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey)

Pioneer handles the bookkeeping for a Swiss Einzelunternehmen: invoices with QR
bills, expenses, asset depreciation, and the year-end numbers you need for your
tax return. Everything runs on your own machine. There is no account to create,
no subscription, and no server holding your books.

<!-- TODO: replace with real screenshots before publishing -->
<!-- ![Dashboard](docs/images/dashboard.png) -->
<!-- ![Invoice with Swiss QR bill](docs/images/invoice.png) -->
<!-- ![Year-end overview](docs/images/year-end.png) -->

---

## Download

Grab the latest build from the [releases page](https://github.com/leon-dueb/pioneer/releases/latest):

- **macOS** (Apple Silicon, M1 or newer) — `pioneer-x.y.z.dmg`
- **Windows** — `pioneer-x.y.z-setup.exe`

Intel Macs aren't covered by the release builds; [build from source](#development)
on one instead.

### First launch: you will see a security warning

Pioneer's builds are **not code-signed**, because Apple and Microsoft signing
certificates cost several hundred francs a year and this project is free. Your
operating system will therefore tell you it can't verify the app. Here's how to
get past it.

**macOS** — you'll see _"Pioneer is damaged and can't be opened"_ or _"cannot be
opened because the developer cannot be verified"_. Drag Pioneer to your
Applications folder, then run:

```bash
xattr -cr /Applications/Pioneer.app
```

Then open it normally. Alternatively, try to open Pioneer once, then go to
**System Settings → Privacy & Security** and click **Open Anyway** next to the
note about Pioneer.

**Windows** — SmartScreen shows _"Windows protected your PC"_. Click **More
info**, then **Run anyway**.

If you'd rather not trust an unsigned binary — a completely reasonable position
for software that touches your finances — [build it from source](#development)
instead. It takes two commands.

---

## Who this is for

Pioneer is built for one specific situation: a **Swiss sole proprietorship
(Einzelunternehmen)** doing cash-basis accounting (Ist-Methode). If you're a
freelancer, consultant, designer, or developer invoicing clients from
Switzerland, it should fit.

It is **not** built for:

- GmbH or AG (no double-entry bookkeeping, no balance sheet obligations)
- VAT-registered businesses (no MwSt handling)
- Companies with employees (no payroll)
- Non-Swiss tax jurisdictions — the depreciation rules, AHV calculations, and
  Formular 14 output are Swiss-specific and won't transfer

**The interface is in Swiss German.** There's no translation layer, and adding
one isn't planned: the domain vocabulary (Ist-Methode, Formular 14, AHV,
Abschreibung) has no clean English equivalent, and everyone filing these forms
reads German anyway. If you don't read German, this app will be hard going.

---

## What it does

**Invoicing** — Create and track invoices with proper Swiss QR bills, so clients
can pay by scanning. Reusable templates for recurring work.

**Expenses** — Record business expenses with categories and Swiss deductibility
rules applied.

**Receipt OCR** — Drop in a PDF or photo of a receipt and have the amount, date,
and vendor extracted automatically. Optional; see [Privacy](#privacy).

**Asset depreciation** — Track equipment and write it down using linear
depreciation on Swiss tax rules.

**Time tracking** — Log billable hours and turn them into invoice lines.

**Year-end close** — Income, expenses, depreciation, private withdrawals, and net
worth pulled together into the figures you need, including Formular 14 and AHV.
Snapshots freeze each year's numbers so your history stays stable.

**Exports** — Excel output for your accountant.

Under the hood: cash-basis accounting throughout (money is recorded when it
moves, not when it's invoiced), soft deletes so nothing is ever truly lost, and a
single SQLite database covering all years.

---

## Privacy

Your accounting data lives in one SQLite file on your machine. No cloud, no
account, no telemetry, no analytics.

**Two things reach the network, both worth knowing about:**

1. **Update checks.** The app asks this repository's releases page whether a
   newer version exists.

2. **Receipt OCR — optional, off unless you enable it.** If you configure a
   Google Gemini API key, receipt images you import are sent to Google's API for
   text extraction. Without a key, the feature is simply unavailable and nothing
   is transmitted. The key is encrypted using Electron's `safeStorage` (which on
   macOS derives its encryption key from the system Keychain) and written to
   `<your-accounting-folder>/.app/secrets/`. It is never stored in plain text and
   never leaves your machine.

Everything else — invoices, customers, amounts, PDFs — stays local.

Back up your accounting folder the way you'd back up any other important
document. Pioneer takes automatic local backups on startup, but those live on the
same disk, and a disk that dies takes both with it.

---

## Development

Requires **Node.js 24+**. Older versions fail while compiling the native
`better-sqlite3` module.

```bash
git clone https://github.com/leon-dueb/pioneer.git
cd pioneer
npm install
npm run dev
```

Build a local app bundle:

```bash
npm run build:mac    # or build:win, build:linux
```

Other useful commands:

```bash
npm run typecheck    # Type-check Node and renderer sides
npm run lint         # ESLint
npm run format       # Prettier
npm run rebuild      # Rebuild native modules after an Electron upgrade
```

### Architecture

Standard Electron three-process split:

```
Renderer (Vue 3)  ←→  Preload bridge  ←→  Main process (Node)  ←→  SQLite
```

The renderer has no direct filesystem or database access — every capability it
has is explicitly declared in the typed `contextBridge` API in `src/preload/`.
Business logic (depreciation, QR bill generation, OCR, year-end math) lives in
`src/main/lib/`, with IPC handlers split one file per domain in `src/main/ipc/`.

**Stack:** Electron 39, Vue 3 (Composition API, `<script setup>`), TypeScript
strict, Tailwind CSS v4, better-sqlite3, PDFKit + swissqrbill, electron-vite.

More detail in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Full behavioural
spec in [`docs/SPEC.md`](docs/SPEC.md). Schema in
[`docs/DB_SCHEMA.sql`](docs/DB_SCHEMA.sql).

---

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for
setup, conventions, and what's in and out of scope.

Security issues: please report privately, see [SECURITY.md](SECURITY.md).

---

## A caveat worth stating plainly

Pioneer is one person's software, built first for their own books. It has no
automated test suite yet, and it is not a substitute for an accountant. Check the
numbers it produces before you file anything with them. If you find a case where
it's wrong, please [open an issue](https://github.com/leon-dueb/pioneer/issues) —
that's genuinely useful.

---

## License

[MIT](LICENSE) © Leon Dübendorfer
