import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const profileRoot = mkdtempSync(join(tmpdir(), 'pioneer-dev-audit-'))
const booksFolder = join(profileRoot, 'books')
const userDataFolder = join(profileRoot, 'user-data')

function electronPath() {
  if (process.platform === 'win32')
    return join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
  if (process.platform === 'darwin') {
    return join(
      root,
      'node_modules',
      'electron',
      'dist',
      'Electron.app',
      'Contents',
      'MacOS',
      'Electron'
    )
  }
  return join(root, 'node_modules', 'electron', 'dist', 'electron')
}

function createSchemaEightFixture() {
  mkdirSync(userDataFolder, { recursive: true })
  const result = spawnSync(electronPath(), [join(root, 'scripts', 'dev-audit-fixture.cjs')], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PIONEER_DEV_BOOKS_DIR: booksFolder
    }
  })

  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`Could not create synthetic SQLite fixture: ${result.stderr || result.stdout}`)
  }
}

function cleanup(exitCode, message) {
  if (message) console.error(message)
  rmSync(profileRoot, { recursive: true, force: true })
  process.exitCode = exitCode
}

try {
  createSchemaEightFixture()
} catch (error) {
  cleanup(1, error instanceof Error ? error.message : String(error))
  throw error
}

console.log(`Synthetic books: ${booksFolder}`)
console.log(`Synthetic user data: ${userDataFolder}`)
console.log('The normal bootstrap store is intentionally unreachable in this profile.')

if (process.env.PIONEER_DEV_AUDIT_SETUP_ONLY === '1') {
  console.log('Synthetic audit setup completed.')
  cleanup(0)
} else {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  let completed = false
  const complete = (exitCode, message) => {
    if (completed) return
    completed = true
    cleanup(exitCode, message)
  }

  let child
  try {
    child = spawn(npm, ['run', 'dev'], {
      cwd: root,
      env: {
        ...process.env,
        PIONEER_DEV_PROFILE: '1',
        PIONEER_DEV_BOOKS_DIR: booksFolder,
        PIONEER_DEV_USER_DATA_DIR: userDataFolder
      },
      stdio: 'inherit'
    })
  } catch (error) {
    complete(
      1,
      `Could not start synthetic Electron process: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  if (child) {
    child.once('error', (error) => {
      complete(1, `Could not start synthetic Electron process: ${error.message}`)
    })
    child.once('exit', (code, signal) => {
      const message = signal
        ? `Synthetic Electron process ended with signal ${signal}`
        : code && code !== 0
          ? `Synthetic Electron process exited ${code}`
          : undefined
      complete(code ?? 1, message)
    })
  }
}
