// Durations as people type them into the time-entry sheet, stored as whole minutes.

/**
 * Minutes from "1:30", "1.5", "1,5", "1.5 h", "90 min" or "90m"; null when the text isn't a
 * positive duration of at most a day. A bare number is hours.
 */
const MAX_MINUTES = 24 * 60

export function parseDurationMinutes(input: string): number | null {
  const text = input.trim().toLowerCase().replace(',', '.')
  if (!text) return null

  let minutes: number | null = null
  const clock = /^(\d+):([0-5]\d)$/.exec(text)
  const inMinutes = /^(\d+)\s*(?:m|min|minuten)$/.exec(text)
  const inHours = /^(\d+(?:\.\d+)?|\.\d+)\s*(?:h|std\.?|stunden)?$/.exec(text)
  if (clock) minutes = Number(clock[1]) * 60 + Number(clock[2])
  else if (inMinutes) minutes = Number(inMinutes[1])
  else if (inHours) minutes = Math.round(Number(inHours[1]) * 60)

  return minutes !== null && Number.isFinite(minutes) && minutes > 0 && minutes <= MAX_MINUTES
    ? minutes
    : null
}

/** "1:30" for 90 minutes: the form the sheet shows an existing duration in. */
export function formatDurationInput(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`
}
