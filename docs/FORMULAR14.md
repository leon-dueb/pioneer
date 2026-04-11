# Formular 14 Sektion B — Tax Logic

Canton Thurgau, for sole proprietorships without double-entry bookkeeping.
All Formular values are in **whole CHF** (rounded). Detail attachments keep Rappen.

## Required Attachments

1. Formular 14 Sektion B (filled by hand from app display)
2. Income & expense listing (PDF)
3. Net worth statement per 31.12. (PDF)
4. Depreciation schedule (PDF, if assets exist)
5. Private account statement (PDF, deposits/withdrawals)

---

## Tab 1: Income (Einnahmen)

```sql
SELECT ROUND(SUM(amount), 2)
FROM transactions
WHERE type = 'income'
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL
```

---

## Tab 2: Expenses (Ausgaben)

Three values needed for the Formular:

```sql
-- Gross deductible (full amount before private share deduction):
SELECT ROUND(SUM(amount), 2) AS brutto
FROM transactions
WHERE type = 'expense'
  AND is_deductible = 1
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL

-- Effective deductible (after business_use_percent):
SELECT ROUND(SUM(amount * business_use_percent / 100.0), 2) AS effektiv
FROM transactions
WHERE type = 'expense'
  AND is_deductible = 1
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL

-- Private share = brutto - effektiv
-- (displayed as deduction under Ziffer 4 in the Formular)

-- Non-deductible (shown separately, NOT in Formular 14):
SELECT ROUND(SUM(amount), 2)
FROM transactions
WHERE type = 'expense'
  AND is_deductible = 0
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL
```

---

## Tab 3: Depreciation (Abschreibungen)

For each asset with `status IN ('active', 'sold')` and `purchase_date` year <= target year:

```
depreciable_base     = purchase_price * (business_use_percent / 100)
annual_depreciation  = ROUND(depreciable_base / useful_life_years, 2)

-- For year Y:
years_elapsed        = Y - purchase_year + 1
prior_depreciated    = MIN(annual_depreciation * (years_elapsed - 1), depreciable_base)
depreciation_Y       = MIN(annual_depreciation, MAX(0, depreciable_base - prior_depreciated))
book_value_Y         = MAX(0, depreciable_base - MIN(annual_depreciation * years_elapsed, depreciable_base))
```

For sold assets: depreciation applies up to and including the sale year (full year).
If `strftime('%Y', sold_at) < Y`: depreciation = 0.

Total depreciation for the year = SUM of all assets' depreciation_Y.

---

## Tab 4: Private Account (Privateinlagen / -entnahmen)

```sql
-- Explicit deposits (Einlagen):
SELECT ROUND(SUM(amount), 2)
FROM transactions
WHERE type = 'private_einlage'
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL

-- Implicit deposits (expense/asset paid from private account):
SELECT ROUND(SUM(amount * business_use_percent / 100.0), 2)
FROM transactions
WHERE type IN ('expense', 'capital_expenditure')
  AND account_type = 'private'
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL

-- Withdrawals (Entnahmen):
SELECT ROUND(SUM(amount), 2)
FROM transactions
WHERE type = 'private_entnahme'
  AND strftime('%Y', date) = :year
  AND deleted_at IS NULL
```

---

## Tab 5: Net Worth (Vermögenslage per 31.12.)

```
Business assets =
    year_end_snapshots[year].bank_balance
  + year_end_snapshots[year].receivables_end
  - year_end_snapshots[year].supplier_payables
  + SUM(book_value of assets WHERE status = 'active' AND deleted_at IS NULL)
```

Note: Only `status = 'active'` assets. Sold/disposed assets have no book value in net worth.
Tab 3 uses `active` + `sold` (depreciation runs through sale year). Tab 5 uses `active` only.

---

## Tab 6: Formular 14 Sektion B Mapping

Display in the UI (whole CHF, rounded):

```
Umsatz (Ziffer 1)
  Einnahmen auf Bankkonto (1c)        = SUM(income)
  + Kundenguthaben Ende {year}        = snapshots[year].receivables_end
  - Kundenguthaben Anfang {year}      = snapshots[year-1].receivables_end
  = Umsatz

Warenaufwand (Ziffer 2)               = 0 (digital services)

Bruttogewinn (Ziffer 3)               = Umsatz

Geschäftsausgaben (Ziffer 4f)
  Laufende Ausgaben brutto            = SUM(deductible expenses, full amount)
  + Abschreibungen                    = SUM(depreciation_this_year)
  + Supplier Payables Differenz       = snapshots[year].supplier_payables
                                        - snapshots[year-1].supplier_payables
  = Total brutto

  davon Privatanteile (Abzug Ziffer 4)
  = SUM(amount - amount * bup/100) for expenses with bup < 100

  = Verbleiben als Geschäftsunkosten  = Total brutto - Privatanteile

Gewinn (Ziffer 5)                     = Bruttogewinn - Geschäftsunkosten
```

### Rounding Rule

All values displayed in Tab 6 are rounded to whole CHF using standard rounding (0.50 rounds up).
This matches the Thurgau Wegleitung: "Setzen Sie die Beträge nur in ganzen Franken ein."

### Supplier Payables Beiblatt

If supplier_payables > 0 for the current or previous year, the PDF export automatically
includes an explanatory note:
"In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten
Ende {year} CHF X / Ende {year-1} CHF Y = Differenz CHF Z."

### First-Year Alert

If no snapshot exists for year-1 AND no sent invoices per 31.12.{year-1} exist in the DB:
Show a non-dismissable warning. User must create a snapshot for year-1 with
receivables_end = 0 (or their actual value) before the Formular can be generated.

---

## Tab 7: AHV Calculator (informational only)

```
Income <= CHF 10'100       → Minimum contribution CHF 530
CHF 10'101 - CHF 60'500   → Sliding scale (5.371% to 10.00%)
> CHF 60'500               → 10.00%

Additional:
  FAK Thurgau:               1.30%
  Verwaltungskosten:          ~3-5% on AHV contributions (varies by Ausgleichskasse)
```

Input: Gewinn from Tab 6.
Note: The AHV calculator is an estimate. The Ausgleichskasse computes the
definitive amount based on the tax assessment. Show disclaimer in UI.

The AHV contribution itself is NOT deductible in Formular 14 (it's deducted
on the main Steuererklärung, not on the business income form).
