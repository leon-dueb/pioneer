<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'

defineProps<{
  disabled?: boolean
}>()

const model = defineModel<boolean>({ default: false })
</script>

<template>
  <SwitchRoot
    v-model="model"
    :disabled="disabled"
    class="inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line-control bg-pressed p-px transition-colors duration-hover ease-out data-[state=checked]:border-ink data-[state=checked]:bg-ink data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45"
  >
    <SwitchThumb
      class="size-4 rounded-full bg-ink-2 transition duration-reveal ease-travel data-[state=checked]:translate-x-4 data-[state=checked]:bg-canvas"
    />
  </SwitchRoot>
</template>
