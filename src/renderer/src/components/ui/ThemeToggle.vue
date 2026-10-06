<script setup lang="ts">
import { useTheme } from '../../composables/useTheme'
import type { ThemeMode } from '../../composables/themeState'

const { mode, setMode } = useTheme()

const options: { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Dunkel' },
  { value: 'light', label: 'Hell' },
  { value: 'system', label: 'System' }
]
</script>

<template>
  <div
    role="radiogroup"
    aria-label="Darstellung"
    class="inline-flex rounded-sm border border-line-control p-0.5"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="mode === option.value"
      class="h-control-sm rounded-xs px-3 text-small transition-colors duration-hover"
      :class="
        mode === option.value ? 'bg-pressed text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
      "
      @click="setMode(option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
