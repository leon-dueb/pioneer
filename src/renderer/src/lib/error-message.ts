// Electron wraps errors thrown in the main process as
// "Error invoking remote method 'assets:sell': Error: <message>"; toasts should show only the message.
const IPC_PREFIX = /^Error invoking remote method '[^']*': (?:\w*Error: )?/

/** The user-facing text of a caught error, without Electron's IPC wrapper. */
export function errorMessage(error: unknown, fallback = 'Unbekannter Fehler'): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return raw.replace(IPC_PREFIX, '').trim() || fallback
}
