import { ref } from 'vue'
import { errorMessage } from '../lib/error-message'

/** `milestone` is an earned moment (invoice created or paid, year closed): the logo mark. */
export type ToastType = 'success' | 'error' | 'info' | 'warning' | 'milestone'

export interface ToastAction {
  label: string
  run: () => Promise<void>
}

export interface Toast {
  id: number
  type: ToastType
  message: string
  action?: ToastAction
  actionRunning?: boolean
}

/** Oldest toasts are dropped past this, so a burst can't cover the screen. */
const MAX_VISIBLE = 4

const durations = new Map<string, number>()

/** Reads a duration token once (e.g. --duration-toast); falls back when there is no document. */
function readDuration(token: string, fallback: number): number {
  const cached = durations.get(token)
  if (cached !== undefined) return cached
  let duration = fallback
  if (typeof document !== 'undefined') {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
    const value = parseFloat(raw)
    if (Number.isFinite(value) && value > 0) {
      duration = raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : value
    }
  }
  durations.set(token, duration)
  return duration
}

// Toasts with an undo or restore button stay longer so there is time to reach it.
function getToastDuration(hasAction: boolean): number {
  return hasAction
    ? readDuration('--duration-toast-action', 8000)
    : readDuration('--duration-toast', 4000)
}

// Module-level reactive state — shared across all callers
const toasts = ref<Toast[]>([])
let nextId = 0

interface TimerState {
  handle: ReturnType<typeof setTimeout> | null
  /** Milliseconds still to run once resumed. */
  remaining: number
  /** When the current run started, for computing elapsed on pause. */
  startedAt: number
  paused: boolean
}

// Kept outside the toast objects so the reactive list stays plain data.
const timers = new Map<number, TimerState>()

type UseToastApi = {
  toasts: typeof toasts
  show: (type: ToastType, message: string, action?: ToastAction) => number
  remove: (id: number) => void
  pause: (id: number) => void
  resume: (id: number) => void
  /** Runs a toast's action. Disables it (and pauses the auto-dismiss timer) while running; on
   * failure the toast stays open with the action re-enabled and a separate error toast explains
   * what happened. The action's own effect (e.g. restoring a trashed record) is never gated by
   * whether this toast is still visible — see Trash.vue's own restore action for that path. */
  runAction: (id: number) => Promise<void>
  success: (msg: string) => number
  error: (msg: string) => number
  info: (msg: string) => number
  warning: (msg: string) => number
  milestone: (msg: string) => number
}

function remove(id: number): void {
  const timer = timers.get(id)
  if (timer) {
    if (timer.handle) clearTimeout(timer.handle)
    timers.delete(id)
  }
  const idx = toasts.value.findIndex((t) => t.id === id)
  if (idx !== -1) toasts.value.splice(idx, 1)
}

/** Hovering holds a toast open — you can't read what you can't catch. */
function pause(id: number): void {
  const timer = timers.get(id)
  if (!timer || timer.paused) return
  if (timer.handle) clearTimeout(timer.handle)
  timer.handle = null
  timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt))
  timer.paused = true
}

function resume(id: number): void {
  const timer = timers.get(id)
  if (!timer || !timer.paused) return
  timer.paused = false
  timer.startedAt = Date.now()
  timer.handle = setTimeout(() => remove(id), timer.remaining)
}

export function useToast(): UseToastApi {
  function show(type: ToastType, message: string, action?: ToastAction): number {
    const id = nextId++
    toasts.value.push({ id, type, message, action, actionRunning: false })

    // Evict the oldest toast that is not an unread error; errors must stay until dismissed.
    while (toasts.value.length > MAX_VISIBLE) {
      const evictable = toasts.value.find((toast) => toast.type !== 'error') ?? toasts.value[0]
      remove(evictable.id)
    }

    // Errors stay until dismissed: they must not vanish before they are read.
    if (type !== 'error') {
      const duration = getToastDuration(Boolean(action))
      timers.set(id, {
        handle: setTimeout(() => remove(id), duration),
        remaining: duration,
        startedAt: Date.now(),
        paused: false
      })
    }
    return id
  }

  async function runAction(id: number): Promise<void> {
    const toast = toasts.value.find((t) => t.id === id)
    if (!toast || !toast.action || toast.actionRunning) return
    pause(id)
    toast.actionRunning = true
    try {
      await toast.action.run()
      remove(id)
    } catch (err) {
      toast.actionRunning = false
      resume(id)
      show('error', errorMessage(err, 'Aktion fehlgeschlagen'))
    }
  }

  return {
    toasts,
    show,
    remove,
    pause,
    resume,
    runAction,
    success: (msg: string) => show('success', msg),
    error: (msg: string) => show('error', msg),
    info: (msg: string) => show('info', msg),
    warning: (msg: string) => show('warning', msg),
    milestone: (msg: string) => show('milestone', msg)
  }
}
