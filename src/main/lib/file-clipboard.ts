import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/**
 * Puts a real file reference (not a text path) on the macOS clipboard, so pasting into
 * Finder, Mail, etc. attaches the actual file.
 *
 * Electron's `clipboard` module in the installed 39.8.3 build only has the old synchronous
 * API (writeBuffer/writeText/...), not the newer 'text/uri-list' ClipboardItem format that
 * electronjs.org's "latest" docs describe (that page tracks a newer Electron major than what
 * this app is pinned to — confirmed against node_modules/electron/electron.d.ts, not assumed).
 * writeBuffer's raw macOS formats (NSFilenamesPboardType needs a binary plist; public.file-url
 * alone is reported unreliable for some paste targets, e.g. Mail/Gmail) are neither simple nor
 * confidently correct for this version without a working native window to test against.
 *
 * `osascript … "set the clipboard to (POSIX file …)"` is a plain macOS mechanism, independent
 * of Electron's clipboard internals entirely, and sets both public.file-url and the legacy
 * NSFilenamesPboardType — satisfying both Finder and Mail. This app is macOS-only per spec, so
 * no cross-platform fallback is implemented.
 *
 * Callers must only ever pass a path the main process itself resolved (e.g. via the document
 * service) — never a renderer-supplied path — the same boundary the existing openPdf/reveal
 * handlers already enforce. The path is passed as a script argument (no shell, no string
 * interpolation into the AppleScript source), so it cannot inject additional AppleScript.
 *
 * NOTE: the underlying macOS mechanism is empirically verified on this host — running this
 * exact `osascript` invocation against a synthetic file leaves `«class furl»` on the system
 * clipboard (checked with `osascript -e 'clipboard info'`). What is NOT verified is Pioneer
 * itself calling it end-to-end and a real paste into Finder/Mail succeeding, because the
 * installed Electron 39.8.3 build cannot reach app-ready on this host (documented macOS 27
 * abort) — there is no running Pioneer window to drive that from. Treat full native copy
 * acceptance as blocked pending a working native launch, not as passed — see
 * docs/verification/pioneer-refinement.md.
 */
const SET_CLIPBOARD_TO_POSIX_FILE_SCRIPT = `
on run argv
  set thePath to item 1 of argv
  set the clipboard to (POSIX file thePath)
end run
`

export async function copyFileToClipboard(absolutePath: string): Promise<void> {
  if (process.platform !== 'darwin') {
    throw new Error('File clipboard copy is only implemented for macOS')
  }
  await execFileAsync('osascript', ['-e', SET_CLIPBOARD_TO_POSIX_FILE_SCRIPT, absolutePath])
}
