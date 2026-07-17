import { ref } from 'vue'

export type ToastType = 'success' | 'error' | 'info' | 'warning'

export interface Toast {
  id: number
  type: ToastType
  message: string
}

/** Oldest toasts are dropped past this, so a burst can't cover the screen. */
const MAX_VISIBLE = 4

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
  show: (type: ToastType, message: string, duration?: number) => number
  remove: (id: number) => void
  pause: (id: number) => void
  resume: (id: number) => void
  success: (msg: string) => number
  error: (msg: string) => number
  info: (msg: string) => number
  warning: (msg: string) => number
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
  function show(type: ToastType, message: string, duration?: number): number {
    const d = duration ?? (type === 'error' ? 5000 : 3000)
    const id = nextId++
    toasts.value.push({ id, type, message })

    while (toasts.value.length > MAX_VISIBLE) {
      remove(toasts.value[0].id)
    }

    timers.set(id, {
      handle: setTimeout(() => remove(id), d),
      remaining: d,
      startedAt: Date.now(),
      paused: false,
    })
    return id
  }

  return {
    toasts,
    show,
    remove,
    pause,
    resume,
    success: (msg: string) => show('success', msg),
    error: (msg: string) => show('error', msg, 5000),
    info: (msg: string) => show('info', msg),
    warning: (msg: string) => show('warning', msg)
  }
}
