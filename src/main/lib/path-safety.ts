import path from 'node:path'

/**
 * Asserts that targetPath is contained within basePath.
 * Throws if a path traversal is detected.
 */
export function assertPathWithin(basePath: string, targetPath: string): void {
  const resolvedBase = path.resolve(basePath)
  const resolvedTarget = path.resolve(targetPath)
  const prefix = resolvedBase + path.sep
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`Path traversal detected: target is not within the accounting folder`)
  }
}

/**
 * Asserts that name contains only alphanumeric characters and safe punctuation
 * (dots, hyphens, underscores). No path separators or special characters allowed.
 */
export function assertSafeFilename(name: string): void {
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new Error(`Unsafe filename: "${name}"`)
  }
}

/**
 * Asserts that a relative, posix-style DB path is safe to join into accountingFolder.
 */
export function assertSafeRelativePath(relativePath: string): void {
  if (
    !relativePath ||
    relativePath.includes('..') ||
    relativePath.startsWith('/') ||
    relativePath.startsWith('\\')
  ) {
    throw new Error('Invalid path')
  }
}
