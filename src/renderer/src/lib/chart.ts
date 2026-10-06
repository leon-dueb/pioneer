// Small pure helpers for the Übersicht month chart.

/** The smallest round number (1, 2, 2.5, 3, 4, 5, 6 or 8 times a power of ten) at or above
 * `value`, so the top gridline and its half read as clean figures; 0 for nothing to show. */
export function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((factor) => factor * power >= value - 1e-9) ?? 10
  return step * power
}

/** An SVG path for a column standing on `baseline` with its left edge at `x`: rounded data end
 * (4px at most), square foot. */
export function columnPath(x: number, width: number, height: number, baseline: number): string {
  if (height <= 0) return ''
  const r = Math.min(4, width / 2, height)
  const top = baseline - height
  const right = x + width
  return [
    `M${x},${baseline}`,
    `V${top + r}`,
    `A${r},${r} 0 0 1 ${x + r},${top}`,
    `H${right - r}`,
    `A${r},${r} 0 0 1 ${right},${top + r}`,
    `V${baseline}`,
    'Z'
  ].join(' ')
}
