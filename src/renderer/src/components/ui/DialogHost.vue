<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Modal from './Modal.vue'
import Button from './button/Button.vue'
import Input from './input/Input.vue'
import { useDialog } from '../../composables/useDialog'

const { activeDialog, resolveConfirm, resolvePrompt, cancelActive } = useDialog()

const promptValue = ref('')

watch(activeDialog, (dialog) => {
  if (dialog?.kind === 'prompt') {
    promptValue.value = dialog.options.defaultValue ?? ''
  }
})

const isOpen = computed(() => Boolean(activeDialog.value))
const isDanger = computed(() => activeDialog.value?.options.variant === 'danger')

const title = computed(() => activeDialog.value?.options.title ?? '')
const message = computed(() => activeDialog.value?.options.message ?? '')
const confirmText = computed(() => activeDialog.value?.options.confirmText ?? 'Bestätigen')
const cancelText = computed(() => activeDialog.value?.options.cancelText ?? 'Abbrechen')

const inputLabel = computed(() => {
  if (activeDialog.value?.kind !== 'prompt') return ''
  return activeDialog.value.options.inputLabel ?? 'Eingabe'
})

const placeholder = computed(() => {
  if (activeDialog.value?.kind !== 'prompt') return ''
  return activeDialog.value.options.placeholder ?? ''
})

function onConfirm() {
  if (!activeDialog.value) return

  if (activeDialog.value.kind === 'confirm') {
    resolveConfirm(true)
    return
  }

  resolvePrompt(promptValue.value)
}

function onCancel() {
  cancelActive()
}

function onClose() {
  cancelActive()
}
</script>

<template>
  <Modal
    :open="isOpen"
    :title="title"
    size="sm"
    @close="onClose"
  >
    <template #body>
      <div v-if="activeDialog" class="space-y-4">
        <p class="text-sm text-text-secondary leading-relaxed">{{ message }}</p>

        <div v-if="activeDialog.kind === 'prompt'" class="space-y-2">
          <label class="text-sm text-text-primary font-medium" for="dialog-host-input">
            {{ inputLabel }}
          </label>
          <Input
            id="dialog-host-input"
            v-model="promptValue"
            :placeholder="placeholder"
            data-autofocus
            @keydown.enter.prevent="onConfirm"
          />
        </div>
      </div>
    </template>

    <template #footer>
      <Button variant="ghost" @click="onCancel">
        {{ cancelText }}
      </Button>
      <Button :variant="isDanger ? 'danger' : 'primary'" data-autofocus @click="onConfirm">
        {{ confirmText }}
      </Button>
    </template>
  </Modal>
</template>
