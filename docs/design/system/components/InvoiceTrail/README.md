# InvoiceTrail

Progress through creating an invoice, drawn as a hiking trail: Kunde → Positionen → Konditionen → Vorschau, ending at a summit. The flag from the logo hops to the current stop; the walked part of the trail turns blue (`signal`).

- Sits under the page title of the invoice editor. Stops are clickable to jump back.
- Hop: 380ms with a small lift. Creating the invoice plants the flag on the summit (520ms, a little overshoot) and the hint line says "Rechnung 2026-042 erstellt. Gipfel erreicht."
- The running total in the header is a `RollingFigure`.
- Also fits other multi-step flows with a clear end: year-end closing, VAT report.
