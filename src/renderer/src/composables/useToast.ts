import { ref } from 'vue'

export type ToastType = 'success' | 'error' | 'info' | 'warning'

export interface Toast {
  id: number
  type: ToastType
  message: string
}

// Module-level reactive state — shared across all callers
const toasts = ref<Toast[]>([])
let nextId = 0

type UseToastApi = {
  toasts: typeof toasts
  show: (type: ToastType, message: string, duration?: number) => number
  remove: (id: number) => void
  success: (msg: string) => number
  error: (msg: string) => number
  info: (msg: string) => number
  warning: (msg: string) => number
}

export function useToast(): UseToastApi {
  function show(type: ToastType, message: string, duration?: number): number {
    const d = duration ?? (type === 'error' ? 5000 : 3000)
    const id = nextId++
    toasts.value.push({ id, type, message })
    setTimeout(() => remove(id), d)
    return id
  }

  function remove(id: number): void {
    const idx = toasts.value.findIndex((t) => t.id === id)
    if (idx !== -1) toasts.value.splice(idx, 1)
  }

  return {
    toasts,
    show,
    remove,
    success: (msg: string) => show('success', msg),
    error: (msg: string) => show('error', msg, 5000),
    info: (msg: string) => show('info', msg),
    warning: (msg: string) => show('warning', msg)
  }
}
