import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outputDirectory = join(root, '.test-out')
const runnerPath = join(outputDirectory, 'main-runner.cjs')
const userDataPath = mkdtempSync(join(tmpdir(), 'pioneer-test-user-data-'))

try {
  await build({
    absWorkingDir: root,
    bundle: true,
    entryPoints: ['tests/main/runner.ts'],
    // pdfkit resolves its font data files (e.g. data/Helvetica.afm) relative to its own
    // __dirname at runtime; bundling it inline would leave those reads pointing at .test-out/.
    external: ['electron', 'better-sqlite3', 'pdfkit'],
    format: 'cjs',
    outfile: runnerPath,
    platform: 'node',
    target: 'node22'
  })

  const electronPath =
    process.platform === 'win32'
      ? join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
      : process.platform === 'darwin'
        ? join(
            root,
            'node_modules',
            'electron',
            'dist',
            'Electron.app',
            'Contents',
            'MacOS',
            'Electron'
          )
        : join(root, 'node_modules', 'electron', 'dist', 'electron')
  // Electron's Chromium sandbox refuses to start as the root user (common inside
  // containers/CI); --no-sandbox lets the real `app` module (and anything relying on it,
  // such as electron-store) keep working instead of falling back to a node-only runtime.
  const runningAsRoot =
    process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() === 0
  const electronArgs = runningAsRoot ? ['--no-sandbox', runnerPath] : [runnerPath]
  const result = spawnSync(electronPath, [...electronArgs, ...process.argv.slice(2)], {
    cwd: root,
    env: { ...process.env, PIONEER_TEST_USER_DATA: userDataPath },
    stdio: 'inherit'
  })

  if (result.error) throw result.error
  if (result.signal === 'SIGABRT' && process.platform === 'darwin') {
    console.error(
      'Native Electron startup aborted before the main process; retrying the same Electron binary in Node mode for the SQLite harness.'
    )
    const fallback = spawnSync(electronPath, [runnerPath, ...process.argv.slice(2)], {
      cwd: root,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PIONEER_TEST_USER_DATA: userDataPath },
      stdio: 'inherit'
    })
    if (fallback.error) throw fallback.error
    process.exitCode = fallback.status ?? 1
  } else {
    process.exitCode = result.status ?? 1
  }
} finally {
  rmSync(userDataPath, { recursive: true, force: true })
}
