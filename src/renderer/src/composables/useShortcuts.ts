import { onBeforeUnmount, onMounted } from 'vue'
import type { AppCommand } from '../../../shared/contracts'
import { openCaptureMenu } from './useCaptureMenu'

type PageAction = 'save' | 'back'

// Page-level handlers for ⌘S and Esc. The most recently mounted one wins, so a sheet opened
// over an editor saves the sheet, not the page underneath.
const handlers: Record<PageAction, (() => void)[]> = { save: [], back: [] }

const OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

function overlayOpen(): boolean {
  return document.querySelector(OVERLAY) !== null
}

function runTop(action: PageAction): void {
  handlers[action].at(-1)?.()
}

/** ⌘S ('save') or Esc ('back') run `handler` while the calling component is mounted. */
export function useShortcut(action: PageAction, handler: () => void): void {
  onMounted(() => handlers[action].push(handler))
  onBeforeUnmount(() => {
    const index = handlers[action].lastIndexOf(handler)
    if (index !== -1) handlers[action].splice(index, 1)
  })
}

/** Focuses the current list's search field, marked with `data-search`. */
function focusSearch(): void {
  const field = document.querySelector<HTMLInputElement>('input[data-search]')
  field?.focus()
  field?.select()
}

function runCommand(command: AppCommand): void {
  if (command === 'save') return runTop('save')
  if (overlayOpen()) return
  if (command === 'capture') openCaptureMenu()
  else if (command === 'search') focusSearch()
}

/** Installs the app-wide listeners. Called once from App.vue. */
export function installShortcuts(): void {
  window.appShell.onCommand(runCommand)
  // Esc closes the topmost overlay first (reka handles that); only a bare Esc leaves the page.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || overlayOpen()) return
    runTop('back')
  })
}
