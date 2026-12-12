# ListToolbar

Sorting and filtering for every flat list (invoices, expenses, transactions). One row of controls above the table, one row of active filters below it.

- **Search** first: matches customer, number and amount ("2480" finds 2’480.00).
- **Status** as a segmented control with live counts for up to three choices. Longer sets use a select with the counts in its options, keeping the toolbar compact.
- **Zeitraum** and **Kunde** as selects. Periods are months, quarters and the fiscal year, never free date ranges in the toolbar.
- **Active filters** show as removable chips on `signal-wash`; two or more add "Alle Filter entfernen". The right edge always shows "n von m · Total CHF …" for exactly what is visible.
- **Sorting** by clicking a column header; a second click reverses it. Default: due date, newest first. Amounts and dates sort descending first, text ascending.
- Filters and sort are remembered per list.
- Empty result: "Nichts gefunden. Vielleicht ein Filter zu viel?" with a hint to remove a filter.
