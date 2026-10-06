import { nextTick, onBeforeUnmount, onMounted } from 'vue'
import type { AppCommand } from '../../../shared/contracts'
import { openCaptureMenu } from './useCaptureMenu'

type PageAction = 'save' | 'back'

// Page-level handlers for ⌘S and Esc. The most recently mounted one wins. Both stay silent while
// a dialog, menu or popover is open, so a key never acts on the page hidden underneath.
const handlers: Record<PageAction, (() => void)[]> = { save: [], back: [] }

const OVERLAY =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"]'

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

async function save(): Promise<void> {
  // A field commits typed text (a date, an amount) on blur; the menu accelerator doesn't move
  // focus, so commit it before saving.
  const focused = document.activeElement
  if (focused instanceof HTMLElement) {
    focused.blur()
    await nextTick()
  }
  runTop('save')
}

function runCommand(command: AppCommand): void {
  if (overlayOpen()) return
  if (command === 'save') void save()
  else if (command === 'capture') openCaptureMenu()
  else if (command === 'search') focusSearch()
}

function isTextEntry(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

let installed = false

/** Installs the app-wide listeners. Called once from App.vue. */
export function installShortcuts(): void {
  if (installed) return
  installed = true
  window.appShell.onCommand(runCommand)
  // Esc closes the topmost overlay first (reka handles that), then leaves a field, and only a
  // bare Esc leaves the page.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
    if (overlayOpen()) return
    if (isTextEntry(event.target)) {
      ;(event.target as HTMLElement).blur()
      return
    }
    runTop('back')
  })
}
