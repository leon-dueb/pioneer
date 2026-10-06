<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from './Dialog.vue'
import Button from './Button.vue'
import Input from './Input.vue'
import Field from './Field.vue'
import { useDialog } from '../../composables/useDialog'

// One global confirm/prompt, driven by useDialog. The title asks the question, the
// message states the consequence ("Buchung löschen?" / "Sie landet im Papierkorb.").
const { activeDialog, resolveConfirm, resolvePrompt, cancelActive } = useDialog()

const promptValue = ref('')
// The last request stays rendered while the dialog fades out.
const shown = ref(activeDialog.value)

watch(activeDialog, (dialog) => {
  if (!dialog) return
  shown.value = dialog
  if (dialog.kind === 'prompt') promptValue.value = dialog.options.defaultValue ?? ''
})

const options = computed(() => shown.value?.options)
const prompt = computed(() => (shown.value?.kind === 'prompt' ? shown.value.options : null))

function onConfirm(): void {
  if (!activeDialog.value) return
  if (activeDialog.value.kind === 'confirm') resolveConfirm(true)
  else resolvePrompt(promptValue.value)
}
</script>

<template>
  <Dialog
    :open="Boolean(activeDialog)"
    :title="options?.title"
    :description="options?.message"
    @close="cancelActive"
  >
    <template v-if="prompt" #body>
      <Field :label="prompt.inputLabel ?? 'Eingabe'">
        <Input
          v-model="promptValue"
          :placeholder="prompt.placeholder ?? ''"
          data-autofocus
          @keydown.enter.prevent="onConfirm"
        />
      </Field>
    </template>

    <template #footer>
      <Button variant="ghost" @click="cancelActive">
        {{ options?.cancelText ?? 'Abbrechen' }}
      </Button>
      <Button
        :variant="options?.variant === 'danger' ? 'danger' : 'signal'"
        data-autofocus
        @click="onConfirm"
      >
        {{ options?.confirmText ?? 'Bestätigen' }}
      </Button>
    </template>
  </Dialog>
</template>
