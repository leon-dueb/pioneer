<script setup lang="ts">
import { ref, watch } from 'vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import { PhCaretDown } from '@phosphor-icons/vue'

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
    disabled: false
  }
)

const open = ref(props.defaultOpen)

watch(
  () => props.defaultOpen,
  (next) => {
    open.value = next
  }
)
</script>

<template>
  <CollapsibleRoot
    v-model:open="open"
    :disabled="disabled"
    :unmount-on-hide="false"
    class="rounded-md border border-line bg-surface"
  >
    <h3>
      <CollapsibleTrigger
        class="flex w-full items-start justify-between gap-4 rounded-md p-4 text-left transition-colors enabled:hover:bg-hover data-[state=open]:rounded-b-none"
      >
        <span class="min-w-0">
          <span class="block text-heading font-semibold text-ink">{{ title }}</span>
          <span v-if="subtitle" class="mt-1 block text-small text-ink-2">{{ subtitle }}</span>
        </span>
        <PhCaretDown
          class="size-icon shrink-0 text-ink-3 transition-transform duration-reveal ease-travel"
          :class="open ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
    </h3>

    <!-- Closed content stays mounted as hidden="until-found", which keeps its box,
         so the border and padding live on an inner element. -->
    <CollapsibleContent>
      <div class="border-t border-line-subtle p-4">
        <slot />
      </div>
    </CollapsibleContent>
  </CollapsibleRoot>
</template>
