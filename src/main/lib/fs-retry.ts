const TRANSIENT_ERROR_CODES = ['EINTR', 'EAGAIN', 'EBUSY']

function isTransientFsError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  if (typeof code === 'string' && TRANSIENT_ERROR_CODES.includes(code)) {
    return true
  }
  // Some callers (e.g. initDB) wrap the original fs error into a new Error whose message
  // still carries the code, so fall back to checking that.
  const message = error instanceof Error ? error.message : undefined
  return message ? TRANSIENT_ERROR_CODES.some((c) => message.includes(c)) : false
}

/**
 * Retries fn on EINTR/EAGAIN/EBUSY, the errno codes a cloud-sync client (iCloud, Dropbox,
 * Synology Drive, OneDrive) can trigger by touching files mid-read/write. Any other error
 * is rethrown immediately. fn may be sync or async.
 */
export async function withTransientFsRetry<T>(
  fn: () => T | Promise<T>,
  { retries = 4, delayMs = 150 }: { retries?: number; delayMs?: number } = {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt >= retries || !isTransientFsError(error)) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)))
    }
  }
}
