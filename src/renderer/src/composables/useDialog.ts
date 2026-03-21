import { ref } from 'vue'

type DialogVariant = 'default' | 'danger'

type BaseDialogOptions = {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: DialogVariant
}

type ConfirmDialogRequest = {
  id: number
  kind: 'confirm'
  options: BaseDialogOptions
  resolve: (value: boolean) => void
}

type PromptDialogOptions = BaseDialogOptions & {
  placeholder?: string
  defaultValue?: string
  inputLabel?: string
}

type PromptDialogRequest = {
  id: number
  kind: 'prompt'
  options: PromptDialogOptions
  resolve: (value: string | null) => void
}

type DialogRequest = ConfirmDialogRequest | PromptDialogRequest

const activeDialog = ref<DialogRequest | null>(null)
const queue: DialogRequest[] = []
let nextId = 1

function flushQueue(): void {
  if (!activeDialog.value && queue.length > 0) {
    const next = queue.shift()
    if (next) activeDialog.value = next
  }
}

function enqueueConfirmDialog(request: ConfirmDialogRequest): Promise<boolean> {
  return new Promise((resolve) => {
    queue.push({ ...request, resolve })
    flushQueue()
  })
}

function enqueuePromptDialog(request: PromptDialogRequest): Promise<string | null> {
  return new Promise((resolve) => {
    queue.push({ ...request, resolve })
    flushQueue()
  })
}

function closeActiveDialog(): void {
  activeDialog.value = null
  flushQueue()
}

type UseDialogApi = {
  activeDialog: typeof activeDialog
  confirm: (options: BaseDialogOptions) => Promise<boolean>
  prompt: (options: PromptDialogOptions) => Promise<string | null>
  resolveConfirm: (value: boolean) => void
  resolvePrompt: (value: string | null) => void
  cancelActive: () => void
}

export function useDialog(): UseDialogApi {
  async function confirm(options: BaseDialogOptions): Promise<boolean> {
    const request: ConfirmDialogRequest = {
      id: nextId++,
      kind: 'confirm',
      options,
      resolve: () => undefined
    }

    return enqueueConfirmDialog(request)
  }

  async function prompt(options: PromptDialogOptions): Promise<string | null> {
    const request: PromptDialogRequest = {
      id: nextId++,
      kind: 'prompt',
      options,
      resolve: () => undefined
    }

    return enqueuePromptDialog(request)
  }

  function resolveConfirm(value: boolean): void {
    const dialog = activeDialog.value
    if (!dialog || dialog.kind !== 'confirm') return
    dialog.resolve(value)
    closeActiveDialog()
  }

  function resolvePrompt(value: string | null): void {
    const dialog = activeDialog.value
    if (!dialog || dialog.kind !== 'prompt') return
    dialog.resolve(value)
    closeActiveDialog()
  }

  function cancelActive(): void {
    const dialog = activeDialog.value
    if (!dialog) return

    if (dialog.kind === 'confirm') {
      dialog.resolve(false)
    } else {
      dialog.resolve(null)
    }

    closeActiveDialog()
  }

  return {
    activeDialog,
    confirm,
    prompt,
    resolveConfirm,
    resolvePrompt,
    cancelActive
  }
}
