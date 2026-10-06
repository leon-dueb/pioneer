<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** Mark height in px. The brand minimum is 16. */
    size?: number
    /** Adds "Pioneer" to the right of the mark. */
    wordmark?: boolean
  }>(),
  { size: 24, wordmark: false }
)

const markSize = computed(() => Math.max(16, props.size))

// Geist's cap height is about 0.7em, so this font size puts the caps at ≈ 55 % of the mark.
// The gap follows the brand sheet (10 at a 36 mark). The −0.02em tracking is the brand spec's
// wordmark value; there is no token for it.
const wordmarkStyle = computed(() => ({
  fontSize: `${Math.round((markSize.value * 0.55) / 0.7)}px`,
  lineHeight: 1,
  letterSpacing: '-0.02em'
}))
const lockupGap = computed(() => `${Math.round((markSize.value * 10) / 36)}px`)
</script>

<template>
  <span
    v-if="wordmark"
    class="inline-flex items-center font-semibold text-logo"
    :style="{ gap: lockupGap }"
  >
    <svg
      viewBox="0 0 64 64"
      :width="markSize"
      :height="markSize"
      fill="currentColor"
      class="shrink-0"
      aria-hidden="true"
    >
      <path d="M4 44 L22 22 L30 12 L36 20 L60 44 Z" />
      <rect x="28" y="1" width="4" height="13" />
      <path d="M32 1 L43 5 L32 9 Z" />
      <rect x="4" y="50" width="56" height="4" />
      <rect x="4" y="58" width="56" height="4" />
    </svg>
    <span :style="wordmarkStyle">Pioneer</span>
  </span>
  <svg
    v-else
    viewBox="0 0 64 64"
    :width="markSize"
    :height="markSize"
    fill="currentColor"
    class="shrink-0 text-logo"
    role="img"
    aria-label="Pioneer"
  >
    <path d="M4 44 L22 22 L30 12 L36 20 L60 44 Z" />
    <rect x="28" y="1" width="4" height="13" />
    <path d="M32 1 L43 5 L32 9 Z" />
    <rect x="4" y="50" width="56" height="4" />
    <rect x="4" y="58" width="56" height="4" />
  </svg>
</template>
