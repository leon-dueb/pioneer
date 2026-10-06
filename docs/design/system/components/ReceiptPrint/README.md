# ReceiptPrint

Capturing an expense prints it: the receipt feeds out of a slot in 9 stepped jerks like a thermal printer (900ms), with a torn zigzag edge. "Abreissen" lifts it off and it flies into the month's receipt tray, whose count bumps.

- Plays when a receipt is captured or imported, once per receipt. Bulk imports skip it and just bump the tray.
- Paper is `paper`/`paper-ink` in `mono`, including the account it was booked to.
- Reduced motion: the receipt appears in place and fades away.
