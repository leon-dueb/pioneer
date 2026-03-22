<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PhCaretDown } from '@phosphor-icons/vue'
import Icon from './Icon.vue'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    defaultOpen?: boolean
    disabled?: boolean
  }>(),
  {
    subtitle: '',
    defaultOpen: true,
    disabled: false,
  }
)

const isOpen = ref(props.defaultOpen)

watch(
  () => props.defaultOpen,
  (next) => {
    isOpen.value = next
  }
)

const chevronClass = computed(() => (isOpen.value ? 'rotate-180' : 'rotate-0'))

const toggle = () => {
  if (props.disabled) return
  isOpen.value = !isOpen.value
}
</script>

<template>
  <section class="rounded-lg border border-border-subtle bg-bg-surface overflow-hidden">
    <button
      type="button"
      class="w-full px-5 py-4 flex items-start justify-between gap-4 text-left hover:bg-bg-hover/50 transition-colors"
      :class="props.disabled ? 'cursor-default hover:bg-transparent' : ''"
      :aria-expanded="isOpen"
      @click="toggle"
    >
      <div>
        <h3 class="text-base font-semibold text-text-primary">{{ props.title }}</h3>
        <p v-if="props.subtitle" class="text-sm text-text-secondary mt-0.5">{{ props.subtitle }}</p>
      </div>
      <Icon
        :icon="PhCaretDown"
        :size="18"
        class="text-text-muted transition-transform duration-150"
        :class="chevronClass"
        aria-hidden="true"
      />
    </button>

    <div v-show="isOpen" class="px-5 pb-5 border-t border-border-subtle/70">
      <div class="pt-4">
        <slot />
      </div>
    </div>
  </section>
</template>
