<script setup lang="ts">
import { Sun, Moon } from 'lucide-vue-next'
import { useTheme } from '../../composables/useTheme'

const { isDark, toggle } = useTheme()
</script>

<template>
  <button
    @click="toggle"
    class="flex items-center justify-center w-8 h-8 rounded-md transition-colors hover:bg-bg-hover text-text-secondary hover:text-text-primary"
    :aria-label="isDark ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'"
  >
    <Sun v-if="isDark" class="w-4 h-4 transition-transform duration-150" />
    <Moon v-else class="w-4 h-4 transition-transform duration-150" />
  </button>
</template>
