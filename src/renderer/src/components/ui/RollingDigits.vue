<script setup lang="ts">
// Split-flap digits (design system: RollingFigure). Each digit is a 0–9 strip that rolls to its
// value; separators and any leading sign stay still. Slots are keyed from the right, so the cents
// keep their identity when the number grows, and a new or dropped place eases its width in or out
// instead of shoving the layout. Nothing moves unless the caller says the change was the user's.
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** The formatted value, e.g. "1’234.50". */
    text: string
    /** Roll the next change. Leave false for loads and reloads; they swap in place. */
    animate?: boolean
    /** What a screen reader hears when the value changes. Defaults to `text`. */
    announce?: string
  }>(),
  { animate: false, announce: undefined }
)

interface Slot {
  key: string
  char: string
  digit: number | null
  /** Digits counted from the right, so the cents settle first. */
  order: number
}

const parts = computed(() => {
  const chars = [...props.text]
  const firstDigit = chars.findIndex((char) => /\d/.test(char))
  const start = firstDigit === -1 ? chars.length : firstDigit
  const body = chars.slice(start)
  const slots: Slot[] = []
  let order = 0
  for (let index = body.length - 1; index >= 0; index--) {
    const char = body[index]
    const isDigit = /\d/.test(char)
    const fromRight = body.length - 1 - index
    slots.unshift({
      key: `${fromRight}:${isDigit ? 'd' : char}`,
      char,
      digit: isDigit ? Number(char) : null,
      order: isDigit ? order++ : 0
    })
  }
  return { prefix: chars.slice(0, start).join(''), slots }
})

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
</script>

<template>
  <span class="roll" :class="{ 'roll--still': !animate }">
    <span class="sr-only" :aria-live="animate ? 'polite' : 'off'">{{ announce ?? text }}</span>
    <span aria-hidden="true" class="roll__digits">
      <span v-if="parts.prefix">{{ parts.prefix }}</span>
      <TransitionGroup tag="span" name="roll-slot" :css="animate">
        <span v-for="slot in parts.slots" :key="slot.key" class="roll__slot">
          <template v-if="slot.digit === null">{{ slot.char }}</template>
          <template v-else>
            <span class="roll__placeholder">{{ slot.char }}</span>
            <span
              class="roll__stack"
              :style="{
                transform: `translateY(-${slot.digit * 10}%)`,
                '--roll-order': slot.order
              }"
            >
              <span v-for="d in DIGITS" :key="d" class="roll__face">{{ d }}</span>
            </span>
          </template>
        </span>
      </TransitionGroup>
    </span>
  </span>
</template>

<style scoped>
.roll {
  display: inline-block;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* clip-path rather than overflow: an inline-block with overflow loses its text baseline. */
.roll__slot {
  position: relative;
  display: inline-block;
  max-width: 1em;
  clip-path: inset(0);
}

.roll__placeholder {
  visibility: hidden;
}

.roll__stack {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  transition: transform var(--duration-travel) var(--ease-travel);
  transition-delay: calc(var(--stagger-digit) * var(--roll-order));
}

.roll__face {
  display: block;
  text-align: center;
}

.roll--still .roll__stack {
  transition: none;
}

.roll-slot-enter-active,
.roll-slot-leave-active {
  transition: max-width var(--duration-travel) var(--ease-travel);
}

.roll-slot-enter-from,
.roll-slot-leave-to {
  max-width: 0;
}

@media (prefers-reduced-motion: reduce) {
  .roll__stack {
    transition-delay: 0s;
  }
}
</style>
