const pad = (value: number): string => String(value).padStart(2, '0')

/** Today's date in local time as YYYY-MM-DD. toISOString() would give the UTC date, which in
 * Switzerland is still yesterday until 01:00 (02:00 in summer). */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
