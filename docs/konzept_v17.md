# Pioneer — Buchhaltungs-App Konzept

> Planungsstand: 18.03.2026  
> Version: v17

---

## Änderungen gegenüber v16

| #   | Änderung                                                                                                                                                                                                                                                                                   | Art                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| 1   | **AHV-Maximalsatz korrigiert** — 10.10% → 10.00% (10.10% war fälschlicherweise aus Arbeitnehmer-Sätzen 8.7+1.4+0.5 addiert; für Selbständigerwerbende gilt eine eigene Skala mit Maximum 10.00%)                                                                                           | Sachfehler              |
| 2   | **FAK Thurgau korrigiert** — ~1.60% → 1.30% (aktueller Satz für Selbständigerwerbende im Kanton Thurgau, Stand 2026)                                                                                                                                                                       | Sachfehler              |
| 3   | **`year_end` aus settings.json entfernt, neue DB-Tabelle `year_end_snapshots`** — Finanzdaten gehören in die Datenbank, nicht in eine Config-Datei. Löst gleichzeitig den Receivables-Query-Bug (bezahlte Rechnungen verloren ihren `sent`-Status und fielen aus dem Kundenguthaben-Query) | Strukturänderung        |
| 4   | **CHECK constraints auf alle Enum-Felder** — `type`, `status`, `account_type` werden auf DB-Ebene validiert                                                                                                                                                                                | DB-Verbesserung         |
| 5   | **Schema-Versionierung via PRAGMA user_version** — neuer Abschnitt für Migrationen                                                                                                                                                                                                         | Neuer Abschnitt         |
| 6   | **Indexes definiert** — für `transactions.date`, `transactions.invoice_id`, `invoices.status`, `invoices.customer_id`                                                                                                                                                                      | DB-Verbesserung         |
| 7   | **Formular 14 Sektion B: Privatanteile aufgefächert** — Formular-Tab zeigt jetzt Brutto-Unkosten minus Privatanteile, wie das Formular es strukturell erwartet                                                                                                                             | Steuerliche Korrektheit |
| 8   | **Abschreibung im Verkaufsjahr = volles Jahr** — explizit dokumentiert                                                                                                                                                                                                                     | Lücke geschlossen       |
| 9   | **Build-Pipeline festgelegt: electron-vite** — inklusive Ordnerstruktur und native Rebuild für better-sqlite3                                                                                                                                                                              | Neuer Abschnitt         |
| 10  | **swissqrbill v4 API korrigiert** — `reference: { type: 'NON' }` existiert nicht; für NON wird das `reference`-Feld weggelassen                                                                                                                                                            | Sachfehler              |
| 11  | **Formular-Beträge in ganzen Franken** — Wegleitung Thurgau verlangt Rundung auf ganze Franken im Formular 14                                                                                                                                                                              | Steuerliche Korrektheit |
| 12  | **Backup-Retention-Policy** — 30 tägliche + 12 monatliche Backups, Rest automatisch gelöscht                                                                                                                                                                                               | Neuer Abschnitt         |
| 13  | **AHV-Beitragspflicht-Datum entfernt** — kein festes Datum mehr im Konzept; abhängig von Geburtsjahr und Anmeldung bei Ausgleichskasse                                                                                                                                                     | Korrektur               |
| 14  | **Verifikationsbeispiele an neue Logik angepasst** — Abschnitt 15 verwendet jetzt `year_end_snapshots` statt JSON                                                                                                                                                                          | Konsistenz              |

---

## 1. Ausgangslage & Ziel

Leon betreibt ein Einzelunternehmen (nicht MwSt-pflichtig, Umsatz unter CHF 100'000/Jahr) mit Einnahmen aus digitalen Dienstleistungen. Er benötigt eine lokale Buchhaltungslösung, die direkt in seinen bestehenden Buchhaltungsordner auf dem Mac integriert ist.

Die App liest und schreibt ausschliesslich in den definierten Buchhaltungsordner. Rechnungen, Belege und die Datenbank liegen sichtbar im Ordner, auffindbar im Finder, versionierbar, direkt vorzeigbar gegenüber dem Steueramt.

**Was das Steueramt (Kanton Thurgau) verlangt:**

Bei vereinfachter Buchführung (Sektion B des Formular 14) sind folgende Beilagen einzureichen:

1. Ausgefülltes Formular 14, Sektion B
2. Gegliederte Aufstellung von Einnahmen und Ausgaben
3. Aufstellung der Vermögenslage per 31.12. (Aktiven und Passiven)
4. Abschreibungstabelle (sofern Abschreibungen getätigt wurden)
5. Kontoblatt Privatkonto (Privateinlagen und -entnahmen)

Beträge im Formular 14 werden in ganzen Franken eingesetzt (Rundung). Rappenbeträge nur intern und in den Detailbeilagen.

**In v1 enthalten:** Einnahmen & Ausgaben erfassen · Rechnungen mit Swiss QR-Code · OCR via Gemini · Assets und lineare Abschreibungen · Kundenstamm · Projekt-Tags · Jahresabschluss (Formular 14 Sektion B + alle Beilagen) · Excel-Export.

**Bewusst für später:** PostFinance CSV-Import · Wiederkehrende Rechnungen · Private Finanzen.

**Nie:** MwSt-Abrechnung · Doppelte Buchhaltung · Offerten.

---

## 2. Tech-Stack

| Bereich      | Entscheid                   | Begründung                                                                           |
| ------------ | --------------------------- | ------------------------------------------------------------------------------------ |
| Framework    | **Electron**                | Ausgereift, direkter Filesystem-Zugriff via Node.js                                  |
| Build-Tool   | **electron-vite**           | Vite-Integration für Electron; definiert Ordnerstruktur (main/, preload/, renderer/) |
| Frontend     | Vue.js + Vite               | Komponentenbasiert, schnell                                                          |
| Styling      | Tailwind CSS v4             | Keine `tailwind.config.js`, alles via CSS (`@theme`, `@layer`)                       |
| Komponenten  | shadcn/vue                  | Nur v4-kompatible Snippets verwenden                                                 |
| Datenbank    | SQLite via `better-sqlite3` | Einzelne lokale Datei, jahresübergreifend, synchron                                  |
| Config       | `electron-store`            | Atomares Schreiben, Schema-Validierung, automatische Defaults                        |
| OCR & AI     | Google Gemini 2.5 Flash     | Multimodal, präzise für Belege                                                       |
| QR-Rechnung  | npm `swissqrbill` (v4.x)    | SPS v2.3 konform, Referenztyp NON                                                    |
| PDF Berichte | Electron `printToPDF()`     | Für Jahresabschluss und Beilagen                                                     |
| Excel-Export | SheetJS (`xlsx` npm)        | Portabilität                                                                         |

**Zwei PDF-Pfade, nicht mischen:** QR-Rechnungen via `swissqrbill` + PDFKit (SIX-Dimensionsvorgaben: Zahlungspart 148×105mm). Jahresabschluss via `printToPDF()`. Nie mischen.

**Gemini API-Key:** Nicht in settings.json. Ausschliesslich macOS Keychain via `safeStorage`.

**Native Module (better-sqlite3):** `better-sqlite3` ist ein C++-Modul und muss für die jeweilige Electron-Version und Architektur (arm64/x64) rebuilt werden. Dafür `@electron/rebuild` in den devDependencies:

```bash
npx @electron/rebuild -m node_modules/better-sqlite3
```

In `electron-vite` kann dies als `postinstall`-Script konfiguriert werden, damit es bei jedem `npm install` automatisch läuft.

---

## 3. Projektstruktur (electron-vite)

```
pioneer/
├── electron.vite.config.ts
├── package.json
├── src/
│   ├── main/              ← Electron Main Process
│   │   ├── index.ts       ← App-Lifecycle, IPC-Handler registrieren
│   │   ├── db.ts          ← SQLite-Initialisierung, Migrations
│   │   ├── stores.ts      ← electron-store Initialisierung
│   │   └── ipc/           ← IPC-Handler nach Domäne
│   │       ├── transactions.ts
│   │       ├── invoices.ts
│   │       ├── assets.ts
│   │       └── year-end.ts
│   ├── preload/           ← Preload Script (contextBridge)
│   │   └── index.ts
│   └── renderer/          ← Vue.js Frontend
│       ├── index.html
│       ├── src/
│       │   ├── App.vue
│       │   ├── views/
│       │   ├── components/
│       │   └── composables/
│       └── ...
└── resources/             ← Icons, Fonts
```

**IPC-Architektur:** Der Renderer kommuniziert nie direkt mit der DB oder dem Filesystem. Alle Daten fliessen über `ipcRenderer.invoke()` → `ipcMain.handle()`. Das Preload-Script exponiert typisierte API-Funktionen via `contextBridge`.

---

## 4. Config-Architektur (electron-store)

```
Config (editierbar, kein Transaktionsbezug)  →  electron-store  →  JSON-Dateien
Transaktionsdaten (Buchhaltung)              →  SQLite          →  accounting.db
Jahresabschluss-Snapshots                    →  SQLite          →  accounting.db
```

### Henne-Ei-Problem beim ersten Start

`bootstrapStore` (in `~/Library/Application Support/Pioneer/`) hält ausschliesslich den Pfad zum Accounting-Ordner. Nach Pfad-Bestimmung werden `settingsStore`, `categoriesStore` und `projectsStore` im `.app/`-Unterordner initialisiert.

```
Erster Start:
  bootstrapStore.get('accounting_folder') → null
  → Onboarding-Dialog: Ordner wählen/erstellen
  → bootstrapStore.set('accounting_folder', gewählterPfad)
  → initStores(accountingFolder)

Folgestarts:
  bootstrapStore.get('accounting_folder') → '/Users/leon/.../Accounting'
  → Alle Stores direkt laden, kein Dialog
```

### Dateien im Accounting-Ordner

```
Accounting/
├── .app/
│   ├── settings.json
│   ├── categories.json
│   ├── projects.json
│   ├── accounting.db
│   └── backups/
│       └── 2026-03-14_accounting.db
├── 2025/
└── 2026/
    ├── Invoices/
    │   └── INV-2026-001_KrimiDating.pdf
    └── Receipts/
        └── REC-2026-001_Digitec.jpg
```

### Backup-Retention

Bei jedem App-Start wird ein Backup erstellt. Um den Ordner nicht endlos wachsen zu lassen, gilt folgende Retention-Policy:

- Die letzten **30 täglichen** Backups werden behalten
- Zusätzlich **12 monatliche** Backups (jeweils das älteste des Monats)
- Alles darüber hinaus wird automatisch gelöscht

Die Bereinigung läuft nach dem Erstellen des neuen Backups, asynchron im Hintergrund.

---

## 5. Settings-Struktur (`settings.json`)

```json
{
  "company": {
    "name": "Vorname Nachname",
    "street": "Musterstrasse",
    "street_number": "12",
    "zip": "8280",
    "city": "Kreuzlingen",
    "country": "CH",
    "email": "vorname@domain.ch",
    "phone": "+41 79 123 45 67"
  },
  "app": {
    "language": "de",
    "auto_backup": true,
    "active_year": 2026
  },
  "accounts": [
    {
      "name": "PostFinance Business",
      "iban": "CH56 0483 5012 3456 7800 9",
      "type": "business",
      "is_default": true
    },
    { "name": "TKB Privat", "iban": null, "type": "private", "is_default": false },
    { "name": "Revolut", "iban": null, "type": "private", "is_default": false }
  ]
}
```

Gegenüber v16: Das `year_end`-Objekt ist komplett entfernt. Alle Jahresend-Finanzdaten (Bankstand, Kundenguthaben, Lieferantenverbindlichkeiten) sind jetzt in der DB-Tabelle `year_end_snapshots` (siehe Abschnitt 6).

---

## 6. Datenbankschema (SQLite)

### Konventionen

- `PRAGMA foreign_keys = ON` bei **jeder** DB-Verbindung zwingend (sonst ignoriert SQLite Fremdschlüssel).
- `PRAGMA user_version` für Schema-Versionierung (siehe Abschnitt 6.8).
- Soft Delete: Alle Tabellen haben `deleted_at`. **Alle** App-Queries filtern `WHERE deleted_at IS NULL`.
- `REAL` für Geldbeträge: ausreichend für CHF-Beträge im relevanten Bereich. Alle Berechnungen mit `ROUND(..., 2)` absichern.
- CHECK constraints auf allen Enum-Feldern zur Validierung auf DB-Ebene.

### Übersicht — 6 Tabellen

```
customers ──→ invoices ──→ invoice_items

transactions   (eigenständig; optional verknüpft mit invoice via invoice_id)

assets         (eigenständig; optional verknüpft mit capital_expenditure-Transaktion)

year_end_snapshots  (eigenständig; ein Eintrag pro abgeschlossenem Jahr)
```

---

### 6.1 `transactions`

```sql
CREATE TABLE transactions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  date                 DATE NOT NULL,
  amount               REAL NOT NULL,
  -- Immer positiv. Richtung wird durch type bestimmt.
  -- Bei Fremdwährungsbelegen: immer der effektive CHF-Betrag laut Bankauszug.
  type                 TEXT NOT NULL CHECK(type IN (
    'income', 'expense', 'capital_expenditure', 'private_einlage', 'private_entnahme'
  )),
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  -- Nur bei type='expense' relevant. Effektivbetrag = amount × (bup/100).
  -- Bei allen anderen Typen immer 100, in UI nicht editierbar.
  category_name        TEXT,
  -- Hardcopy aus categoriesStore beim Speichern (z.B. "Software & Subscriptions").
  -- Ändert sich NICHT bei späterer Kategorie-Umbenennung → Audit-Sicherheit.
  -- Nur bei 'income' und 'expense' gesetzt, sonst NULL.
  is_deductible        INTEGER DEFAULT 1 CHECK(is_deductible IN (0, 1)),
  -- Hardcopy aus categoriesStore. 0 = nicht abzugsfähig (Steuern, AHV).
  account_name         TEXT,
  -- Hardcopy aus settings.accounts (z.B. "PostFinance Business").
  account_type         TEXT CHECK(account_type IN ('business', 'private')),
  -- Privatkonto bei expense = implizite Privateinlage (für Tab 4 Berechnung).
  invoice_id           INTEGER REFERENCES invoices(id),
  -- Nullable. Nur gesetzt wenn Transaktion via "Als bezahlt markieren" entstand.
  project_id           TEXT,
  -- ID aus projects.json. Nullable. Name wird live aus projectsStore gelesen.
  description          TEXT,
  notes                TEXT,
  file_path            TEXT,
  -- Relativer Pfad, z.B. "2026/Receipts/REC-2026-001_Digitec.jpg". Nullable.
  ocr_raw              TEXT,
  -- Rohe JSON-Antwort von Gemini. Nullable.
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_transactions_invoice ON transactions(invoice_id);
```

**Typ-Matrix:**

| type                  | E&A-Ansicht | Formular 14                                                                 | Privatentnahmen/-einlagen             |
| --------------------- | ----------- | --------------------------------------------------------------------------- | ------------------------------------- |
| `income`              | grün        | Einnahmen: `SUM(amount)`                                                    | —                                     |
| `expense`             | rot         | Geschäftsunkosten: `SUM(ROUND(amount × bup/100, 2))` wenn `is_deductible=1` | Einlage wenn `account_type='private'` |
| `capital_expenditure` | grau        | — (nur via Abschreibung)                                                    | Einlage wenn `account_type='private'` |
| `private_einlage`     | lila        | —                                                                           | Einlage: `SUM(amount)`                |
| `private_entnahme`    | lila        | —                                                                           | Entnahme: `SUM(amount)`               |

---

### 6.2 `customers`

```sql
CREATE TABLE customers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  email          TEXT,
  phone          TEXT,
  street         TEXT,
  street_number  TEXT,
  zip            TEXT,
  city           TEXT,
  country        TEXT DEFAULT 'CH',
  notes          TEXT,
  is_active      INTEGER DEFAULT 1 CHECK(is_active IN (0, 1)),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at     TIMESTAMP
);
```

---

### 6.3 `invoices`

```sql
CREATE TABLE invoices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT NOT NULL UNIQUE,  -- "INV-2026-001"
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  date         DATE NOT NULL,
  due_date     DATE,
  status       TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'cancelled')),
  total        REAL NOT NULL DEFAULT 0.0,
  -- Denormalisiert. Wird neu berechnet (SUM von invoice_items.quantity × unit_price)
  -- bei: (a) Speichern einer neuen Position, (b) Bearbeiten einer Position,
  -- (c) Löschen einer Position. Nie manuell setzen.
  currency     TEXT DEFAULT 'CHF',
  notes        TEXT,
  pdf_path     TEXT,
  project_id   TEXT,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_customer ON invoices(customer_id);
```

**Status-Übergänge:**

```
draft → sent → paid
  ↓       ↓
cancelled cancelled
```

- `overdue`: kein DB-Status. Wird live berechnet: `status='sent' AND due_date < today`.
- `draft → paid` direkt: verboten.
- `paid` ist read-only (Lock). Änderung nur via "Zahlung rückgängig".

---

### 6.4 `invoice_items`

```sql
CREATE TABLE invoice_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id),
  description  TEXT NOT NULL,
  quantity     REAL DEFAULT 1,
  unit         TEXT,  -- "h"|"Monat"|"Pauschal"|"Lizenz"|"Tag"|""
  unit_price   REAL NOT NULL,
  -- Kein total-Feld. Live: quantity × unit_price.
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);
```

---

### 6.5 `assets`

```sql
CREATE TABLE assets (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  purchase_price       REAL NOT NULL,
  purchase_date        DATE NOT NULL,
  useful_life_years    INTEGER NOT NULL,
  -- Nutzungsdauer in Jahren. Bestimmt die lineare Abschreibungsrate.
  -- Faustregel: Software/Hardware 3–5 Jahre, Büromöbel 5–10 Jahre.
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  description          TEXT,
  status               TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'disposed')),
  sold_at              DATE,
  sale_price           REAL,
  transaction_id       INTEGER REFERENCES transactions(id),
  -- Optional: verknüpfte capital_expenditure-Transaktion.
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);
```

**Abschreibungslogik (linear, live berechnet, nie gespeichert):**

```
depreciable_base    = purchase_price × (business_use_percent / 100)

-- Für ein gegebenes Jahresabschluss-Jahr Y:
years_elapsed_by_Y  = Y - strftime('%Y', purchase_date) + 1
  -- Im Kaufjahr: volle Jahresabschreibung (keine Monatsproratierung)
  -- Im Verkaufsjahr: ebenfalls volle Jahresabschreibung

annual_depreciation     = ROUND(depreciable_base / useful_life_years, 2)
total_depreciated_by_Y  = MIN(annual_depreciation × years_elapsed_by_Y, depreciable_base)

-- Abschreibung im Jahr Y (für Tab 3):
depreciation_this_year  = MIN(
  annual_depreciation,
  MAX(0, depreciable_base - total_depreciated_by_(Y-1))
)
-- Ergibt 0 sobald Asset vollständig abgeschrieben.

-- Buchwert für Vermögenslage Tab 5 (nur Geschäftsanteil):
business_book_value     = MAX(0, depreciable_base - total_depreciated_by_Y)
```

**Wichtig:** `business_book_value` basiert auf `depreciable_base`, nicht auf `purchase_price`. Bei einem Laptop CHF 2000 mit BUP 50% ist `depreciable_base` = CHF 1000. Nach 4 Jahren Nutzungsdauer ist der Buchwert CHF 0, nicht CHF 1000.

**"Degressiv" vs. "Linear":** Die kantonalen Richtlinien nennen degressive Abschreibungssätze (z.B. 40% p.a. degressiv für IT). Diese App rechnet ausschliesslich linear. Das ist steuerlich konservativ (langsamere Abschreibung = höheres steuerbares Einkommen). Wenn du z.B. `useful_life_years = 5` wählst, entspricht das 20%/Jahr linear. Das Steueramt Thurgau akzeptiert lineare Abschreibungen.

**Sofortabschreibung:** Kaufpreis unter CHF 1'000 kann als direkter Aufwand via `expense` gebucht werden (keine Asset-Anlage nötig). Das ist in der Schweiz als Faustregel akzeptiert.

**Verkaufsjahr:** Ein Asset, das im laufenden Jahr verkauft oder entsorgt wird, erhält die volle Jahresabschreibung für dieses Jahr. Ab dem Folgejahr: keine Abschreibung, kein Buchwert, erscheint nicht mehr in der Vermögenslage.

---

### 6.6 `year_end_snapshots`

```sql
CREATE TABLE year_end_snapshots (
  year                INTEGER PRIMARY KEY,
  bank_balance        REAL NOT NULL DEFAULT 0,
  -- PostFinance-Geschäftskonto-Saldo per 31.12., manuell eingetragen.
  receivables_end     REAL,
  -- Offene Kundenguthaben per 31.12.
  -- Bei Finalisierung: App berechnet aus sent-Rechnungen, User bestätigt oder überschreibt.
  -- NULL = noch nicht finalisiert.
  supplier_payables   REAL NOT NULL DEFAULT 0,
  -- Offene Lieferantenrechnungen per 31.12.
  -- Rechnungen die noch nicht bezahlt sind, aber dem Jahr zuzuordnen sind.
  -- Default 0 (bei Ist-Methode selten relevant).
  finalized_at        TIMESTAMP,
  -- NULL = Jahr noch offen (editierbar).
  -- Timestamp = Snapshot eingefroren (read-only in UI).
  notes               TEXT
);
```

**Warum in der DB statt in settings.json?**

1. Finanzdaten gehören zu den Transaktionsdaten, nicht zur App-Konfiguration. Bei einem DB-Backup sind die Jahresendwerte automatisch dabei.
2. Löst den Receivables-Bug aus v16: Sobald eine Rechnung bezahlt wird, wechselt ihr Status auf `'paid'` und sie fällt aus einem Status-basierten Query raus. Stattdessen wird der Wert bei Finalisierung einmal berechnet, vom User bestätigt und dann persistent gespeichert. Der "Kundenguthaben Anfang Jahr"-Wert für Jahr Y ist einfach `receivables_end` aus dem Snapshot für Y-1.
3. `finalized_at` ermöglicht ein Lock: Einmal finalisierte Jahre können nicht mehr versehentlich geändert werden.

**Workflow Jahresabschluss:**

1. User navigiert zum Jahresabschluss-Tab
2. App berechnet `receivables_end` live: `SELECT ROUND(SUM(total), 2) FROM invoices WHERE status = 'sent' AND date <= '${year}-12-31' AND deleted_at IS NULL`
3. App zeigt berechneten Wert + manuelles Override-Feld
4. User trägt `bank_balance` ein, prüft/überschreibt `receivables_end`, setzt `supplier_payables`
5. "Finalisieren"-Button: setzt `finalized_at = CURRENT_TIMESTAMP`, alle Felder werden read-only
6. "Finalisierung aufheben"-Button (mit Bestätigungsdialog): setzt `finalized_at = NULL`

**Alert-Bedingung (Erstjahr):** Die App zeigt eine nicht wegklickbare Warnung wenn für das Vorjahr kein `year_end_snapshots`-Eintrag existiert UND keine sent-Rechnungen per 31.12. des Vorjahres in der DB vorhanden sind. Der User muss dann explizit einen Snapshot für das Vorjahr mit `receivables_end = 0` anlegen oder einen Override-Wert eintragen.

---

### 6.7 Vollständiges CREATE-Script

```sql
PRAGMA foreign_keys = ON;
PRAGMA user_version = 1;

CREATE TABLE IF NOT EXISTS customers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  email          TEXT,
  phone          TEXT,
  street         TEXT,
  street_number  TEXT,
  zip            TEXT,
  city           TEXT,
  country        TEXT DEFAULT 'CH',
  notes          TEXT,
  is_active      INTEGER DEFAULT 1 CHECK(is_active IN (0, 1)),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at     TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT NOT NULL UNIQUE,
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  date         DATE NOT NULL,
  due_date     DATE,
  status       TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'cancelled')),
  total        REAL NOT NULL DEFAULT 0.0,
  currency     TEXT DEFAULT 'CHF',
  notes        TEXT,
  pdf_path     TEXT,
  project_id   TEXT,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id),
  description  TEXT NOT NULL,
  quantity     REAL DEFAULT 1,
  unit         TEXT,
  unit_price   REAL NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transactions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  date                 DATE NOT NULL,
  amount               REAL NOT NULL,
  type                 TEXT NOT NULL CHECK(type IN (
    'income', 'expense', 'capital_expenditure', 'private_einlage', 'private_entnahme'
  )),
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  category_name        TEXT,
  is_deductible        INTEGER DEFAULT 1 CHECK(is_deductible IN (0, 1)),
  account_name         TEXT,
  account_type         TEXT CHECK(account_type IN ('business', 'private')),
  invoice_id           INTEGER REFERENCES invoices(id),
  project_id           TEXT,
  description          TEXT,
  notes                TEXT,
  file_path            TEXT,
  ocr_raw              TEXT,
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assets (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  purchase_price       REAL NOT NULL,
  purchase_date        DATE NOT NULL,
  useful_life_years    INTEGER NOT NULL,
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  description          TEXT,
  status               TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'disposed')),
  sold_at              DATE,
  sale_price           REAL,
  transaction_id       INTEGER REFERENCES transactions(id),
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

CREATE TABLE IF NOT EXISTS year_end_snapshots (
  year                INTEGER PRIMARY KEY,
  bank_balance        REAL NOT NULL DEFAULT 0,
  receivables_end     REAL,
  supplier_payables   REAL NOT NULL DEFAULT 0,
  finalized_at        TIMESTAMP,
  notes               TEXT
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
```

---

### 6.8 Schema-Versionierung

Die DB nutzt `PRAGMA user_version` zur Versionsverwaltung. Beim App-Start prüft der Main Process die aktuelle Version und führt fehlende Migrationen sequenziell aus.

```javascript
const CURRENT_SCHEMA_VERSION = 1

function migrateDB(db) {
  const version = db.pragma('user_version', { simple: true })

  if (version < 1) {
    // Initiales Schema erstellen (das vollständige CREATE-Script oben)
    db.exec(initialSchema)
    db.pragma(`user_version = 1`)
  }

  // Zukünftige Migrationen:
  // if (version < 2) { db.exec(migrationV2); db.pragma('user_version = 2'); }
}
```

Jede Migration läuft in einer Transaktion. Bei Fehler: Rollback, App zeigt Fehlermeldung und startet nicht.

---

## 7. Sicherheits-Workflows & Kaskadierung

### Rechnungs-Lock

Rechnungen mit `status = 'paid'` sind in der UI vollständig read-only (Positionen, Total, Kunde, Datum). Bearbeitung ist nur möglich nach "Zahlung rückgängig".

**"Als bezahlt markieren":**

1. Dialog öffnet sich: Datum, Betrag, Konto
2. App prüft: Betrag >= `invoice.total`? Falls nicht: Fehler, kein Speichern.
3. Neue `income`-Transaktion mit `invoice_id`, `project_id` der Rechnung
4. `invoices.status = 'paid'`
5. Rechnung wird read-only

**"Zahlung rückgängig":**

1. Bestätigungs-Dialog
2. Verknüpfte `income`-Transaktion: `deleted_at = CURRENT_TIMESTAMP` (Soft Delete)
3. `invoices.status = 'sent'`
4. Rechnung ist wieder editierbar

### Kaskadierung beim Löschen

Wird eine Transaktion mit gesetztem `invoice_id` manuell im E&A-Tab gelöscht (Soft Delete): App prüft danach, ob die Summe aller verbleibenden aktiven Transaktionen mit dieser `invoice_id` noch >= `invoice.total` ist. Falls nicht: `invoices.status = 'sent'`.

### Löschen von Rechnungen

Soft Delete ist ausschliesslich für `status='draft'` und `status='cancelled'` erlaubt. Für alle anderen Status ist der Delete-Button in der UI deaktiviert.

### Fremdwährungsbelege

Wird ein Beleg in EUR (oder anderer Währung) gescannt, zeigt die UI den OCR-erkannten Betrag und eine explizite Warnung: _"Fremdwährung erkannt. Bitte gib den CHF-Betrag laut Bankauszug ein."_ Die DB speichert ausschliesslich den eingegebenen CHF-Betrag.

### Asset-Verkauf

Entkoppelter Prozess: User erfasst eine `income`-Transaktion (Kategorie: Ausserordentlicher Ertrag) und setzt das Asset anschliessend manuell auf Status `sold` mit Datum und Verkaufspreis. Im Jahresabschluss fliesst das verkaufte Asset noch in die Abschreibungsberechnung für die Jahre, in denen es aktiv war (inklusive Verkaufsjahr = volle Abschreibung).

### Finalisierte Jahre

Wenn `year_end_snapshots.finalized_at IS NOT NULL` für ein bestimmtes Jahr, zeigt die UI eine Warnung bei Versuch, Transaktionen oder Rechnungen in diesem Jahr zu bearbeiten. Die App verhindert keine Änderungen (es können nachträglich Korrekturen nötig sein), aber sie weist klar darauf hin, dass der Jahresabschluss dadurch ungültig wird.

---

## 8. Swiss QR-Rechnung (v2.3)

Referenztyp NON (ohne Referenz). Strukturierte Adressen Pflicht (SPS v2.3 ab 22.11.2025).

**IBAN-Prüfung beim ersten Start:** QR-IBANs (IID 30000–31999) sind mit NON nicht kombinierbar. App prüft und zeigt Warnung.

```javascript
import { createWriteStream } from 'node:fs'
import PDFDocument from 'pdfkit'
import { SwissQRBill } from 'swissqrbill/pdf'

const data = {
  currency: 'CHF',
  amount: invoice.total,
  creditor: {
    name: settings.company.name,
    address: settings.company.street,
    buildingNumber: settings.company.street_number,
    zip: parseInt(settings.company.zip),
    city: settings.company.city,
    country: settings.company.country,
    account: defaultAccount.iban
  },
  debtor: {
    name: customer.name,
    address: customer.street,
    buildingNumber: customer.street_number,
    zip: parseInt(customer.zip),
    city: customer.city,
    country: customer.country
  }
  // Kein reference-Feld = NON (ohne Referenz).
  // swissqrbill v4 leitet den Referenztyp automatisch ab:
  // QR-IBAN → QRR erwartet, regulärer IBAN ohne reference → NON.
}

const pdf = new PDFDocument({ size: 'A4' })
const qrBill = new SwissQRBill(data)
qrBill.attachTo(pdf)
pdf.pipe(createWriteStream(outputPath))
pdf.end()
```

---

## 9. OCR & KI — Google Gemini

**Modell:** Gemini 2.5 Flash.

**Prompt:**

```
Analysiere diesen Beleg und extrahiere folgende Felder als JSON:
{ "date": "YYYY-MM-DD", "amount": 12.50, "vendor": "Migros", "currency": "CHF" }
Wenn ein Feld nicht erkennbar ist, setze null. Gib nur das JSON zurück, nichts sonst.
```

**Workflow:**

1. Drag & Drop oder Datei-Picker → Base64 → Gemini API
2. JSON-Antwort füllt Datum, Betrag, Vendor vor (User muss immer bestätigen)
3. Bei Fremdwährung: Warnung + CHF-Feld-Override
4. Datei → `{JAHR}/Receipts/REC-{JAHR}-{NNN}_{Vendor}.{ext}`
5. `file_path` + `ocr_raw` auf Transaktion gespeichert

---

## 10. Excel-Export (SheetJS)

Ablage: `{JAHR}/Export_{DATUM}.xlsx`

| Sheet               | Inhalt                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transaktionen       | date, type, category_name, account_name, amount, business_use_percent, amount_effective, description, notes, file_path, is_deductible, project_name |
| Rechnungen          | number, customer, date, due_date, status, total, pdf_path, project_name                                                                             |
| Rechnungspositionen | invoice_number, description, quantity, unit, unit_price, total                                                                                      |
| Assets              | name, purchase_price, purchase_date, useful_life_years, business_use_percent, status, annual_depreciation, business_book_value_current              |
| Kunden              | name, email, phone, address                                                                                                                         |

---

## 11. App-Startup-Logik

1. `bootstrapStore` laden. Falls `accounting_folder = null` → Onboarding.
2. `initStores(accountingFolder)` — lädt alle Stores, erstellt Defaults falls fehlend.
3. DB öffnen. Sofort: `PRAGMA foreign_keys = ON`.
4. Schema-Migration prüfen und ausführen (siehe 6.8).
5. Backup: `accounting.db` → `.app/backups/{DATUM}_accounting.db`. Retention-Policy anwenden.
6. Filesystem-Sync-Check (asynchron, nach UI-Load): `transactions.file_path` und `invoices.pdf_path` auf Existenz prüfen; Dateien im Ordner auf DB-Eintrag prüfen.
7. Fehler-Modal bei Diskrepanzen (nicht schliessbar ohne Bestätigung). Kein automatisches Reparieren.
8. Jahreswechsel-Check: `active_year < aktuelles Jahr` → Dialog.

---

## 12. Jahresabschluss per 31.12.

### Tab 1: Einnahmen

```sql
SELECT ROUND(SUM(amount), 2) FROM transactions
WHERE type = 'income'
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL
```

### Tab 2: Ausgaben

```sql
-- Abzugsfähig (brutto, also der volle Betrag VOR Privatanteil-Abzug):
SELECT ROUND(SUM(amount), 2) AS brutto,
       ROUND(SUM(amount * business_use_percent / 100.0), 2) AS effektiv,
       ROUND(SUM(amount) - SUM(amount * business_use_percent / 100.0), 2) AS privatanteil
FROM transactions
WHERE type = 'expense'
  AND is_deductible = 1
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL

-- Nicht abzugsfähig (separat angezeigt, fliesst nicht in Formular 14):
SELECT ROUND(SUM(amount), 2)
FROM transactions
WHERE type = 'expense'
  AND is_deductible = 0
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL
```

### Tab 3: Abschreibungen

Für jedes Asset mit `status IN ('active', 'sold')` und `strftime('%Y', purchase_date) <= year`:

```
annual_depreciation = ROUND(depreciable_base / useful_life_years, 2)
depreciation_this_year = MIN(annual_depreciation, MAX(0, depreciable_base - total_depreciated_by_(year-1)))
```

Bei `status = 'sold'`: Abschreibung nur berechnen wenn `strftime('%Y', sold_at) >= year`. Also: Abschreibung läuft bis einschliesslich Verkaufsjahr.

Summe aller `depreciation_this_year` = Abschreibungsbetrag für dieses Jahr.

Detailaufstellung (Name, Kaufpreis, BUP, Basis, Abschreibung/Jahr, Kumuliert, Buchwert) wird im PDF-Export als Abschreibungstabelle beigelegt.

### Tab 4: Privateinlagen / Privatentnahmen

```sql
-- Explizite Einlagen:
SELECT ROUND(SUM(amount), 2) FROM transactions
WHERE type = 'private_einlage'
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL

-- Implizite Einlagen (Geschäftsausgabe oder Asset-Kauf mit Privatkonto):
SELECT ROUND(SUM(amount * business_use_percent / 100.0), 2) FROM transactions
WHERE type IN ('expense', 'capital_expenditure')
  AND account_type = 'private'
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL

-- Entnahmen:
SELECT ROUND(SUM(amount), 2) FROM transactions
WHERE type = 'private_entnahme'
  AND strftime('%Y', date) = '{year}'
  AND deleted_at IS NULL
```

### Tab 5: Vermögenslage per 31.12.

```
Geschäftsvermögen =
  year_end_snapshots[year].bank_balance
  + year_end_snapshots[year].receivables_end
  - year_end_snapshots[year].supplier_payables
  + SUM(business_book_value WHERE status = 'active')
  -- Nur 'active', nicht 'sold' oder 'disposed'.
  -- Tab 3 (Abschreibungen) braucht 'active'+'sold', weil Abschreibungen bis Verkaufsjahr anfallen.
  -- Tab 5 (Vermögenslage) braucht nur 'active': ein verkauftes Asset ist per Verkaufsdatum
  -- nicht mehr im Geschäftsvermögen. 'disposed' hat per Definition keinen Restwert.
```

### Tab 6: Ergebnis & Formular 14 Sektion B

Dieser Tab dient zum Abtippen in das offizielle Formular 14. Labels in einfacher Sprache mit Formularnummern in Klammern. Beträge in ganzen Franken (gerundet), wie die Wegleitung es verlangt.

**Formular-Mapping:**

```
Ziffer 1c: Einnahmen auf Bankkonto (Ziffer 1c)
  = SUM(income.amount)                                  → gerundet auf ganze CHF

Kundenguthaben Ende {year}
  = year_end_snapshots[year].receivables_end             → gerundet

Kundenguthaben Anfang {year}
  = year_end_snapshots[year-1].receivables_end           → gerundet
  (Falls kein Vorjahres-Snapshot existiert: Alert, User muss Wert manuell eintragen)

Umsatz (Ziffer 1 gesamt)
  = Einnahmen + Kundenguthaben Ende - Kundenguthaben Anfang

Warenaufwand (Ziffer 2)
  = CHF 0 (digitale Dienstleistungen)

Bruttogewinn (Ziffer 3)
  = Umsatz

Geschäftsausgaben brutto (Ziffer 4f)
  = SUM(amount) aller abzugsfähigen Ausgaben
  + Abschreibungen (Tab 3)
  + (supplier_payables[year] - supplier_payables[year-1])

davon Privatanteile (Abzug unter Ziffer 4)
  = SUM(amount - amount × bup/100) aller abzugsfähigen Ausgaben mit bup < 100

Total abzugsfähig (Verbleiben als Geschäftsunkosten)
  = Geschäftsausgaben brutto - Privatanteile

Gewinn (Ziffer 5)
  = Bruttogewinn - Total abzugsfähig
```

**Darstellung in der UI:**

```
Umsatz (Ziffer 1)                              2'700
Warenaufwand (Ziffer 2)                             0
Bruttogewinn (Ziffer 3)                         2'700

Geschäftsausgaben (Ziffer 4f)                     780
  davon Privatanteile (Abzug Ziffer 4)            -54
  = Total abzugsfähig                             726

Gewinn (Ziffer 5)                               1'974
```

**Beiblatt zu Ziffer 4f:** Wenn `supplier_payables > 0`, muss dem Steuerformular ein Beiblatt beigelegt werden mit der Erläuterung: _"In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten Ende {year} CHF X / Ende {year-1} CHF Y = Differenz CHF Z."_ Die App druckt dieses Beiblatt automatisch im PDF-Export mit.

**Herleitung der Brutto-Ausgaben für Ziffer 4f:** Das Formular ist so strukturiert, dass unter 4f die vollen Unkosten stehen und darunter die Privatanteile abgezogen werden. Wenn die App die Effektivbeträge direkt einsetzt und Privatanteile = 0 zeigt, passt das nicht zur Formularstruktur und könnte bei einer Prüfung Rückfragen auslösen. Darum: Bruttobetrag in 4f, Privatanteile als Abzug, Netto als "Verbleiben als Geschäftsunkosten".

### Tab 7: AHV-Kalkulator

```
Einkommen <= CHF 10'100      → Mindestbeitrag CHF 530
CHF 10'101 - CHF 60'500      → Sinkende Skala (5.371% bis 10.00%)
> CHF 60'500                 → 10.00%

Aufschlüsselung (Maximalsatz für Selbständigerwerbende):
  AHV/IV/EO:     10.00%
  FAK TG:         1.30%
  Verwaltungskosten: 3-5% auf die AHV-Beiträge (kassenabhängig)
```

Hinweis in UI: _"Provisorisch. Massgebend ist der Bescheid der Ausgleichskasse."_

Der AHV-Kalkulator ist ein Schätzwerkzeug, nicht Teil des Steuerformulars. Er nimmt den Gewinn aus Tab 6, rechnet die AHV-Beiträge auf (weil diese vom steuerbaren Einkommen abgezogen werden dürfen, berechnet die Ausgleichskasse sie auf dem Bruttoeinkommen), und zeigt den geschätzten Beitrag.

---

## 13. Screens & Navigation

Sidebar: Dashboard · Einnahmen & Ausgaben · Rechnungen · Assets · Kunden · Jahresabschluss · Einstellungen · Jahreswähler.

**Dashboard:** Einnahmen YTD · Ausgaben YTD (effektiv) · Nettogewinn YTD · Offene Rechnungen · Überfällig (Badge rot) · Letzte 5 Transaktionen.

**Einnahmen & Ausgaben:** Tabelle mit Filter (Jahr, Typ, Kategorie, Konto, Projekt, Nur mit Beleg). `business_use_percent < 100` zeigt Betrag mit Tooltip. `account_type='private'` bei expense zeigt Badge "Privatkonto".

**Rechnungen:** Status-Badges (Entwurf, Versendet, Überfällig, Bezahlt, Storniert). Aktionen: PDF generieren · Als versendet markieren · Als bezahlt markieren · Zahlung rückgängig · Stornieren. Löschen (Soft Delete) nur für `status='draft'` und `status='cancelled'`.

**Assets:** Tabelle mit Status-Badges. Detail: Abschreibungsplan aller Jahre tabellarisch.

---

## 14. Jahresübergang

Assets laufen automatisch weiter (Formel liest `purchase_date`, braucht keinen Zähler). Offene Rechnungen werden beim Finalisieren als `receivables_end` im Snapshot gespeichert und erscheinen automatisch als "Kundenguthaben Anfang Jahr" im nächsten Jahresabschluss.

Manuell: Neuen `year_end_snapshots`-Eintrag für das aktuelle Jahr anlegen (bank_balance eintragen). Neuen Jahresordner anlegen (App schlägt vor).

---

## 15. Rechtliche Grundlagen

| Thema                | Regel                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------- |
| Buchführungspflicht  | Art. 957 Abs. 2 OR: Einnahmen-Ausgaben-Rechnung + Vermögenslage                         |
| Buchführungsmethode  | Ist-Methode: Buchung nur bei effektivem Geldfluss                                       |
| Abschreibungen       | Linear. Unter CHF 1'000 Sofortabzug als Faustregel zulässig                             |
| Aufbewahrungspflicht | 10 Jahre für alle Belege und Rechnungen                                                 |
| Nicht abzugsfähig    | Einkommenssteuer, Vermögenssteuer, AHV-Beiträge                                         |
| QR-Rechnung          | SPS v2.3 (ab 22.11.2025), strukturierte Adressen Pflicht, Referenztyp NON               |
| MwSt                 | Nicht registriert (Umsatz < CHF 100'000)                                                |
| AHV                  | Beitragspflicht gemäss Anmeldung bei Ausgleichskasse; Satz 5.371%-10.00% + FAK TG 1.30% |
| Steuerformular       | Kanton Thurgau Formular 14, Sektion B (ohne kaufmännische Buchhaltung)                  |
| Formular-Beträge     | Ganze Franken (gerundet), ausser in Detailbeilagen                                      |
| Beilagen             | Einnahmen/Ausgaben-Aufstellung, Vermögenslage, Abschreibungstabelle, Privatkonto        |

---

## 16. Verifikation & Beispiele

Dieser Abschnitt beweist an konkreten Zahlen, dass alle kritischen Workflows korrekte Ergebnisse liefern. Er ist kein Bestandteil der App, er dient zur Verifikation des Konzepts vor dem Coding.

---

### Szenario: Steuerjahr 2026

**Stammdaten:**

- Kunde: KrimiDating GmbH
- Asset: MacBook Air, gekauft 01.03.2026, CHF 1'800, BUP 80%, 4 Jahre Nutzungsdauer
- 2 Rechnungen, diverse Ausgaben

---

### 16.1 Rechnungsworkflow: Erstellen → Senden → Bezahlen

**Schritt 1: Rechnung erstellen**

UI: Neue Rechnung für KrimiDating, 1 Position "Webentwicklung April" 10h × CHF 120.

```sql
-- invoice_items nach Speichern:
| id | invoice_id | description           | quantity | unit_price |
| 1  | 1          | Webentwicklung April  | 10       | 120.00     |

-- invoices nach Speichern (total wird neu berechnet = 10 × 120 = 1200):
| id | number        | customer_id | date       | status | total   |
| 1  | INV-2026-001  | 1           | 2026-04-30 | draft  | 1200.00 |

-- transactions: noch keine (draft erzeugt keine Transaktion)
```

**Schritt 2: Als versendet markieren**

```sql
-- invoices:
| id | number        | status |
| 1  | INV-2026-001  | sent   |

-- transactions: noch keine
```

**Schritt 3: Als bezahlt markieren** (Datum: 15.05.2026, Betrag CHF 1200, Konto: PostFinance Business)

```sql
-- Neue Transaktion:
| id | date       | amount  | type    | category_name | account_type | invoice_id |
| 1  | 2026-05-15 | 1200.00 | income  | Services      | business     | 1          |

-- invoices:
| id | number        | status | total   |
| 1  | INV-2026-001  | paid   | 1200.00 |

-- Rechnung ist jetzt read-only (Lock).
```

**Verifizierung:** Einnahmen-Query Tab 1 gibt `1200.00`. Rechnung erscheint nicht mehr in "Offene Rechnungen". ✓

---

### 16.2 Zahlung rückgängig machen

Angenommen der Betrag war falsch. User klickt "Zahlung rückgängig".

```sql
-- VORHER:
transactions: | id=1 | deleted_at=NULL  |
invoices:     | id=1 | status='paid'    |

-- NACHHER:
transactions: | id=1 | deleted_at='2026-05-16 10:00:00' |  ← Soft Delete
invoices:     | id=1 | status='sent'                    |  ← zurückgesetzt

-- Die Transaktion existiert noch in der DB (Audit-Sicherheit),
-- aber alle App-Queries filtern WHERE deleted_at IS NULL.
-- Einnahmen-Query gibt jetzt 0.00 — korrekt.
```

User erfasst korrigierte Zahlung CHF 1'200 neu → neue Transaktion id=2.

```sql
transactions:
| id | date       | amount  | deleted_at |
| 1  | 2026-05-15 | 1200.00 | 2026-05-16 |  ← unsichtbar in App
| 2  | 2026-05-16 | 1200.00 | NULL       |  ← aktiv
```

**Verifizierung:** Einnahmen-Query gibt `1200.00` (nur id=2). Keine Doppelzählung. ✓

---

### 16.3 Ausgabe mit Privatkonto (implizite Einlage)

User kauft Headset CHF 180 für 70% geschäftliche Nutzung, bezahlt mit Yuh-Privatkonto.

```sql
-- Neue Transaktion:
| id | date       | amount | type    | category_name | business_use_percent | account_type | is_deductible |
| 3  | 2026-06-10 | 180.00 | expense | Hardware      | 70                   | private      | 1             |

-- Berechnung:
effektiver Geschäftsaufwand = ROUND(180.00 × 70 / 100, 2) = 126.00
implizite Privateinlage     = ROUND(180.00 × 70 / 100, 2) = 126.00
-- (der private Anteil CHF 54 ist weder Einlage noch Aufwand — er existiert schlicht nicht im System)
```

**Tab 2 Query (Geschäftsunkosten):** `SUM(180 × 70/100)` = CHF 126.00 ✓

**Tab 4 Query (implizite Einlagen):**

```sql
SELECT ROUND(SUM(amount * business_use_percent / 100.0), 2)
FROM transactions
WHERE type IN ('expense', 'capital_expenditure')
  AND account_type = 'private'
  AND strftime('%Y', date) = '2026'
  AND deleted_at IS NULL
-- Ergibt: 126.00 ✓
```

---

### 16.4 Asset-Abschreibung: 4 Jahre durchgerechnet

**Asset:** MacBook Air, Kauf 01.03.2026, CHF 1'800, BUP 80%, 4 Jahre.

```
depreciable_base = 1800 × 80/100 = 1440.00
annual_depreciation = ROUND(1440 / 4, 2) = 360.00
```

| Jahr | years_elapsed | total_depreciated_bis_Vorjahr | depreciation_this_year | business_book_value |
| ---- | ------------- | ----------------------------- | ---------------------- | ------------------- |
| 2026 | 1             | 0.00                          | 360.00                 | 1080.00             |
| 2027 | 2             | 360.00                        | 360.00                 | 720.00              |
| 2028 | 3             | 720.00                        | 360.00                 | 360.00              |
| 2029 | 4             | 1080.00                       | 360.00                 | 0.00                |
| 2030 | 5             | 1440.00 (= base)              | 0.00                   | 0.00                |

`MIN(360, MAX(0, 1440 - 1080)) = MIN(360, 360) = 360` für 2029 ✓  
`MIN(360, MAX(0, 1440 - 1440)) = MIN(360, 0) = 0` für 2030 ✓ (kein Überschreiten der Basis)

**Vermögenslage 2026:** business_book_value = CHF 1'080.00 ✓

---

### 16.5 Vollständiger Jahresabschluss 2026

**Alle Transaktionen (aktiv, `deleted_at IS NULL`):**

| id  | Datum      | Typ                 | Betrag  | BUP | Effektiv | is_deductible | account_type |
| --- | ---------- | ------------------- | ------- | --- | -------- | ------------- | ------------ |
| 2   | 2026-05-16 | income              | 1200.00 | 100 | 1200.00  | —             | business     |
| 3   | 2026-06-10 | expense (Hardware)  | 180.00  | 70  | 126.00   | 1             | private      |
| 4   | 2026-07-01 | expense (Software)  | 240.00  | 100 | 240.00   | 1             | business     |
| 5   | 2026-07-15 | expense (Steuern)   | 350.00  | 100 | 350.00   | 0             | business     |
| 6   | 2026-08-01 | capital_expenditure | 1800.00 | 80  | —        | —             | business     |
| 7   | 2026-09-01 | income              | 900.00  | 100 | 900.00   | —             | business     |

**year_end_snapshots für 2026 (User hat finalisiert):**

```sql
| year | bank_balance | receivables_end | supplier_payables | finalized_at        |
| 2026 | 3450.00      | 600.00          | 0.00              | 2027-01-15 10:00:00 |
```

(receivables_end: INV-2026-002, CHF 600, status='sent' per 31.12.2026)

**Kein Vorjahres-Snapshot vorhanden (Erstjahr):**
User wurde durch Alert aufgefordert und hat Snapshot angelegt:

```sql
| year | bank_balance | receivables_end | supplier_payables | finalized_at        |
| 2025 | 2100.00      | 0.00            | 0.00              | 2027-01-15 09:55:00 |
```

---

**Tab 1 — Einnahmen:**

```
SUM(income.amount) = 1200 + 900 = CHF 2'100.00
```

**Tab 2 — Ausgaben:**

```
Brutto abzugsfähig:  180 + 240 = CHF 420.00
Privatanteile:       180 × (1 - 70/100) = CHF 54.00
Effektiv abzugsfähig: CHF 366.00
(Steuern CHF 350 fliessen nicht in Formular 14, werden separat angezeigt)
```

**Tab 3 — Abschreibungen:**

```
MacBook Air: CHF 360.00
```

**Tab 4 — Privateinlagen/-entnahmen:**

```
Implizite Einlage (Hardware, Privatkonto): CHF 126.00
Explizite Einlagen/Entnahmen: CHF 0.00
```

**Tab 5 — Vermögenslage:**

```
Bankstand              3'450.00
+ offene Rechnungen      600.00
- Supplier Payables        0.00
+ MacBook Buchwert     1'080.00
─────────────────────────────
Geschäftsvermögen      5'130.00
```

**Tab 6 — Formular 14 Sektion B (in ganzen Franken):**

```
Umsatz (Ziffer 1)
  Einnahmen auf Bankkonto (1c)           2'100
  + Kundenguthaben Ende 2026               600
  - Kundenguthaben Anfang 2026               0
  = Umsatz                               2'700

Warenaufwand (Ziffer 2)                       0
Bruttogewinn (Ziffer 3)                   2'700

Geschäftsausgaben (Ziffer 4f)
  Laufende Ausgaben (brutto)               420
  + Abschreibungen                         360
  + Supplier Payables Differenz              0
  = Total brutto                           780
  davon Privatanteile (Abzug Ziffer 4)     -54
  = Verbleiben als Geschäftsunkosten       726

Gewinn (Ziffer 5)                         1'974
```

**Probe (Plausibilität):** Einnahmen CHF 2'100 minus Ausgaben CHF 366 minus Abschreibungen CHF 360 = CHF 1'374. Das Formular zeigt CHF 1'974, weil der Umsatz die Kundenguthaben-Anpassung enthält (+CHF 600 offene Rechnung). Das ist korrekt nach CH-Steuerlogik. ✓

---

### 16.6 Edge Case: Rechnung über zwei Jahresgrenzen

INV-2026-003, CHF 800, Datum 20.12.2026, bezahlt 10.01.2027.

**Jahresabschluss 2026:**

- Transaktion noch nicht vorhanden (Ist-Methode, noch nicht bezahlt)
- Rechnung status='sent' → fliesst in `receivables_end` des 2026-Snapshots: +CHF 800
- Fliesst in Umsatz 2026 über die Kundenguthaben-Anpassung ✓

**Jahresabschluss 2027:**

- Zahlung kommt 10.01.2027 → income-Transaktion CHF 800 in 2027
- Kundenguthaben Anfang 2027 = `year_end_snapshots[2026].receivables_end` = enthält CHF 800
- Umsatz 2027: Einnahmen inkl. CHF 800 + Kundenguthaben Ende 2027 - Kundenguthaben Anfang 2027 (inkl. CHF 800) = Nettobeitrag aus dieser Rechnung ist CHF 0
- Kein Doppelzählen ✓

**Warum der Snapshot-Ansatz dieses Problem löst:** In v16 berechnete die App die Vorjahres-Kundenguthaben live über ein Query (`status='sent' AND date <= 31.12.{year-1}`). Sobald die Rechnung bezahlt wurde, wechselte der Status auf `paid` und fiel aus dem Query raus. Im neuen Ansatz ist der Wert zum Zeitpunkt der Finalisierung eingefroren und wird nicht mehr durch spätere Statusänderungen beeinflusst.

---

### 16.7 Zusammenfassung: Was kann schiefgehen und wie ist es abgesichert?

| Risiko                                                              | Absicherung                                                                       |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Bezahlte Rechnung wird versehentlich geändert                       | Invoice Lock: status='paid' → read-only                                           |
| Bezahlte Rechnung wird versehentlich gelöscht                       | Delete-Button nur aktiv bei status='draft' und 'cancelled'                        |
| Transaktion wird gelöscht, Rechnung bleibt fälschlicherweise 'paid' | Kaskadierung prüft SUM nach Soft Delete                                           |
| Abschreibung überschreitet depreciable_base                         | `MIN(..., depreciable_base)` in Formel                                            |
| Privatanteil fliesst in Unternehmensgewinn                          | `ROUND(amount × bup/100, 2)` als Effektivbetrag                                   |
| Kategorie wird umbenannt, alte Queries brechen                      | category_name als Hardcopy auf Transaktion                                        |
| Soft-Delete-Fehler (gelöschte Zeilen in Summen)                     | `WHERE deleted_at IS NULL` in allen Queries                                       |
| Fremdwährung mit falschem Betrag                                    | UI-Warnung + manueller CHF-Override                                               |
| Asset vollständig abgeschrieben, weiter Abschreibung                | `MIN(annual_depreciation, MAX(0, base - prior))` gibt 0                           |
| Verkauftes Asset erscheint in Vermögenslage Tab 5                   | Tab 5 filtert `WHERE status = 'active'` (nicht 'sold')                            |
| Vorjahres-Kundenguthaben nach Rechnungszahlung falsch               | `year_end_snapshots` speichert den Wert persistent bei Finalisierung              |
| Erstjahr: Kundenguthaben Vorjahr unbekannt                          | Alert wenn kein Vorjahres-Snapshot existiert und keine Vorjahres-Rechnungen in DB |
| Finalisiertes Jahr wird versehentlich geändert                      | Warnung in UI wenn Transaktionen in finalisiertem Jahr bearbeitet werden          |
| Schema-Änderung in v2 bricht bestehende DB                          | PRAGMA user_version + sequenzielle Migrationen                                    |
| Ungültiger Enum-Wert in DB                                          | CHECK constraints auf type, status, account_type                                  |

---

## 17. Offene Punkte (für spätere Versionen)

- PostFinance CSV-Import
- Wiederkehrende Rechnungen
- Private Finanzen
- Styleguide (Farb-Token, Typografie-Skala)
- Technisches Architektur-Dokument (Electron IPC, Vue-Komponenten-Baum, Preload-API)
