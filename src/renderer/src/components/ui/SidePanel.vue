<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { PhX } from '@phosphor-icons/vue'

const props = defineProps<{
  open: boolean
  title?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-[39]" @click="emit('close')" />
    <Transition name="slide-panel">
      <div
        v-if="open"
        class="fixed top-0 right-0 bottom-0 w-[560px] bg-bg-elevated border-l border-border z-40 flex flex-col overflow-hidden"
        style="box-shadow: -4px 0 24px rgba(0,0,0,0.07)"
      >
        <!-- Header -->
        <div class="flex items-center justify-between h-14 px-6 border-b border-border shrink-0">
          <span class="text-lg font-semibold text-text-primary">{{ title }}</span>
          <button
            type="button"
            class="p-1.5 rounded-md hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors"
            @click="emit('close')"
          >
            <PhX :size="16" />
          </button>
        </div>
        <!-- Body -->
        <div class="flex-1 overflow-y-auto">
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.slide-panel-enter-active { transition: transform 0.25s ease; }
.slide-panel-leave-active { transition: transform 0.2s ease; }
.slide-panel-enter-from,
.slide-panel-leave-to { transform: translateX(100%); }
</style>
