import { nextTick, onUnmounted, watch, type Ref } from 'vue'

/**
 * Stack of open overlay tokens, shared across ALL overlay instances (Modal and
 * SidePanel alike). Two things depend on it:
 *
 *  - only the topmost overlay reacts to Escape and traps Tab, so a dialog opened
 *    over a side panel closes just the dialog;
 *  - body scroll-lock is released only once every overlay has closed, rather
 *    than being toggled per-instance.
 *
 * Because both overlay types share this one stack, they coordinate with each
 * other — a per-component stack would let a closing Modal unlock scrolling while
 * a SidePanel underneath is still open.
 */
const overlayStack: symbol[] = []

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

export interface UseOverlayBehaviorOptions {
  /** Getter for the overlay's open state. */
  isOpen: () => boolean
  /** The overlay's panel element — the focus-trap boundary. */
  panelRef: Ref<HTMLElement | null>
  /** Called when Escape is pressed while this overlay is topmost. */
  onEscape: () => void
  /** Return false to opt out of Escape handling. Defaults to enabled. */
  closeOnEscape?: () => boolean
}

/**
 * Focus trap + Escape + body scroll-lock for a teleported overlay, coordinated
 * across every overlay on screen. Mirrors the lifecycle the overlay's `open`
 * prop drives, including the immediate run — an overlay mounted with open=true
 * (DialogHost does exactly this) must trap focus straight away.
 */
export function useOverlayBehavior(options: UseOverlayBehaviorOptions): void {
  const instanceToken = Symbol('overlay')
  let previouslyFocused: HTMLElement | null = null

  function getFocusable(): HTMLElement[] {
    return options.panelRef.value
      ? Array.from(options.panelRef.value.querySelectorAll<HTMLElement>(FOCUSABLE))
      : []
  }

  function isTopmost(): boolean {
    return overlayStack[overlayStack.length - 1] === instanceToken
  }

  function trapFocus(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return
    if (!isTopmost()) return
    const focusable = getFocusable()
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    if (e.shiftKey) {
      if (document.activeElement === first) {
        e.preventDefault()
        last.focus()
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  function onEscapeKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return
    if (options.closeOnEscape && !options.closeOnEscape()) return
    if (!isTopmost()) return
    options.onEscape()
  }

  function pushToStack(): void {
    if (overlayStack.includes(instanceToken)) return
    const wasEmpty = overlayStack.length === 0
    overlayStack.push(instanceToken)
    if (wasEmpty) document.body.style.overflow = 'hidden'
  }

  function removeFromStack(): void {
    const idx = overlayStack.indexOf(instanceToken)
    if (idx !== -1) overlayStack.splice(idx, 1)
    if (overlayStack.length === 0) document.body.style.overflow = ''
  }

  watch(
    options.isOpen,
    async (isOpen) => {
      if (isOpen) {
        previouslyFocused = document.activeElement as HTMLElement
        document.addEventListener('keydown', onEscapeKey)
        document.addEventListener('keydown', trapFocus)
        pushToStack()
        await nextTick()
        const autofocusTarget =
          options.panelRef.value?.querySelector<HTMLElement>('[data-autofocus], [autofocus]')
        if (autofocusTarget) {
          autofocusTarget.focus()
          return
        }
        const focusable = getFocusable()
        if (focusable.length) focusable[0].focus()
      } else {
        document.removeEventListener('keydown', onEscapeKey)
        document.removeEventListener('keydown', trapFocus)
        removeFromStack()
        previouslyFocused?.focus()
      }
    },
    { immediate: true }
  )

  onUnmounted(() => {
    document.removeEventListener('keydown', onEscapeKey)
    document.removeEventListener('keydown', trapFocus)
    removeFromStack()
  })
}
