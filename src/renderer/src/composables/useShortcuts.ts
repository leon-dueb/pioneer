import { nextTick, onBeforeUnmount, onMounted } from 'vue'
import type { AppCommand } from '../../../shared/contracts'
import { openCaptureMenu } from './useCaptureMenu'

type PageAction = 'save' | 'back'

interface Registration {
  run: () => void
  /** The overlay (a sheet) the handler belongs to; unset for a page. */
  overlay?: () => Element | null | undefined
}

// Page-level handlers for ⌘S and Esc. The most recently mounted one wins. Both stay silent while
// a dialog, menu or popover is open, so a key never acts on the page hidden underneath. The one
// exception is a ⌘S handler registered with its own overlay: it runs while that overlay is the
// topmost one (a sheet saving itself), never under a confirm or menu opened on top of it.
const handlers: Record<PageAction, Registration[]> = { save: [], back: [] }

const OVERLAY =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"]'

function overlayOpen(): boolean {
  return document.querySelector(OVERLAY) !== null
}

/** The overlay on top: portals append to <body>, so the last one in document order. Tooltips are
 * passing hover hints and don't count, nor does an overlay still animating out after it closed. */
function topOverlay(): Element | null {
  const overlays = [...document.querySelectorAll(OVERLAY)].filter(
    (element) =>
      element.getAttribute('role') !== 'tooltip' && element.getAttribute('data-state') !== 'closed'
  )
  return overlays.at(-1) ?? null
}

/** The handler that may act now: the newest page one with no overlay open, or the newest one
 * belonging to the overlay on top. */
function current(action: PageAction): Registration | undefined {
  const top = topOverlay()
  return handlers[action].findLast((entry) =>
    entry.overlay ? top !== null && entry.overlay() === top : top === null
  )
}

function runTop(action: PageAction): void {
  current(action)?.run()
}

/**
 * ⌘S ('save') or Esc ('back') run `handler` while the calling component is mounted. With
 * `overlay` (e.g. a sheet's dialog element) the handler belongs to that overlay and runs only
 * while it is open and on top. Esc on an overlay stays with reka, which closes it.
 */
export function useShortcut(
  action: PageAction,
  handler: () => void,
  options: { overlay?: () => Element | null | undefined } = {}
): void {
  const registration: Registration = { run: handler, overlay: options.overlay }
  onMounted(() => handlers[action].push(registration))
  onBeforeUnmount(() => {
    const index = handlers[action].lastIndexOf(registration)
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
  const registration = current('save')
  if (!registration) return
  // A field commits typed text (a date, an amount) on blur; the menu accelerator doesn't move
  // focus, so commit it before saving.
  const focused = document.activeElement
  if (focused instanceof HTMLElement) {
    focused.blur()
    await nextTick()
  }
  registration.run()
}

function runCommand(command: AppCommand): void {
  // ⌘S decides in runTop, since a sheet on top may save itself.
  if (command === 'save') void save()
  else if (overlayOpen()) return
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
