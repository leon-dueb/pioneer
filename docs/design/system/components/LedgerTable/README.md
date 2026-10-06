# LedgerTable

The workhorse: invoices, expenses, transactions. Dense like a timetable: 36px rows, one flat list. Sorting and filtering come from `ListToolbar` above it.

- **Headers are quiet.** Sentence case, `label` style (12px, 500, `ink-3`), never uppercase. The unit lives in the header ("Betrag CHF") so the cells stay bare numbers. The sorted column turns `ink` and gets a small `signal-text` arrow: the only colour in the header row.
- Amounts: right-aligned, tabular, Swiss format (`12’480.50`, minus `−`).
- Identifiers (invoice no., account codes) in `mono`, `ink-2`.
- Totals get the accounting double rule (`pn-total`), and say what they include.
- Expenses and credits stay `ink`. Colour is for status pills only.
