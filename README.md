# Pioneer — Swiss Accounting for Solo Founders

Last update: 14.04.2026

Pioneer is a lightweight, local-first accounting application for Swiss sole proprietorships (Einzelunternehmen). It runs on macOS and helps freelancers and small business owners manage invoices, expenses, assets, and year-end accounting with Swiss tax compliance built in.

## What It Does

### Core Features

- **Invoice Management** – Create, send, track, and manage invoices with Swiss QR-code support
- **Expense Tracking** – Record business expenses with automatic categorization and tax deductibility rules
- **Asset Depreciation** – Track assets with linear depreciation following Swiss tax requirements
- **PDF OCR Import** – Automatically extract invoice/receipt data using Google's Gemini 2.5 Flash
- **Cash-Basis Accounting** – Record transactions using the Ist-Methode (cash basis) as required by Swiss law
- **Year-End Process** – Generate financial snapshots and year-end reports on demand
- **Multi-Account Support** – Manage multiple business and private accounts
- **Dark Mode** – Native macOS appearance support

### Data Security

- **100% Local** – All data stored in SQLite database on your machine (no cloud sync required)
- **Keychain Integration** – API keys securely stored in macOS Keychain, never in plain text
- **No User Tracking** – No telemetry, no external dependencies for core functionality

## Technical Stack

- **Framework:** Electron (Node.js + Vue.js 3)
- **Database:** SQLite (single `accounting.db` file)
- **Styling:** Tailwind CSS + Radix Vue components
- **PDF Generation:** PDFKit + swissqrbill (Swiss QR invoices)
- **OCR:** Google Generative AI (Gemini 2.5 Flash)
- **State Management:** Electron Store (JSON-based settings)

## Architecture

Pioneer uses the standard Electron IPC pattern:
- **Renderer Process (Vue.js)** – UI components, forms, views
- **Main Process (Node.js)** – Database operations, IPC handlers, file I/O
- **Preload Script** – Secure bridge between renderer and main

```
Renderer (Vue) ←→ IPC ←→ Main Process ←→ SQLite / Settings
```

## Development

### Install

```bash
npm install
```

### Development Server

```bash
npm run dev
```

### Build for macOS

```bash
npm run build:mac
```

### Release Build

```bash
npm run release:mac
```

### Type Checking & Linting

```bash
npm run typecheck
npm run lint
npm run format
```

### Rebuild Native Modules

```bash
npm run rebuild
```

## Key Design Principles

- **Ist-Methode (Cash Basis)** – Transactions recorded when money moves, not when invoiced
- **Soft Deletes** – Historical data is never permanently deleted
- **Year-End Snapshots** – Financial data frozen at year-end for audit trails
- **Swiss Compliance** – Built for Einzelunternehmen with Formular 14 tax filing in mind
- **Single Database** – One `accounting.db` file spans all years (no file-per-year complexity)

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Documentation

Detailed documentation is available in `/docs`:
- `SPEC.md` – Complete specification and business logic
- `ARCHITECTURE.md` – Technical architecture details
- `DB_SCHEMA.sql` – Database schema and relationships
- `AI_UPDATE_GUIDE.md` – Guidelines for AI-assisted development

## License

[Add appropriate license]

---

Built with ❤️ for Swiss freelancers and small business owners.
