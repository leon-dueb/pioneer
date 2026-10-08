/**
 * Runs tasks with the same key one after another, in the order they were queued; different keys
 * run independently. A failed task doesn't stop the ones queued after it.
 */
export function createSerialQueue(): <T>(key: unknown, task: () => Promise<T>) => Promise<T> {
  const tails = new Map<unknown, Promise<unknown>>()
  return <T>(key: unknown, task: () => Promise<T>): Promise<T> => {
    const previous = tails.get(key) ?? Promise.resolve()
    const next = previous.then(task, task)
    tails.set(key, next)
    const forget = (): void => {
      if (tails.get(key) === next) tails.delete(key)
    }
    next.then(forget, forget)
    return next
  }
}
