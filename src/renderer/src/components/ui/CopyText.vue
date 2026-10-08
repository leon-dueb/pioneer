<script setup lang="ts">
// An identifier (invoice number, IBAN) that copies itself on click. The characters flip like a
// departure board to "Kopiert" and back; screen readers hear "Kopiert" through a live region.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { motionMs } from '../../composables/useReducedMotion'
import { useToast } from '../../composables/useToast'

const props = defineProps<{
  /** What the button shows, in mono. */
  text: string
  /** What lands on the clipboard; defaults to the text. */
  value?: string
  /** Accessible name and tooltip, e.g. "Rechnungsnummer kopieren". */
  label: string
}>()

const COPIED = 'Kopiert'

const toast = useToast()

const width = computed(() => Math.max(props.text.length, COPIED.length))
const pad = (value: string): string => value.padEnd(width.value, ' ')

const chars = ref<string[]>([...pad(props.text)])
/** Bumped per character to restart its flip animation (the span is re-keyed). */
const flips = ref<number[]>(chars.value.map(() => 0))
const copied = ref(false)

let timers: ReturnType<typeof setTimeout>[] = []

function clearTimers(): void {
  timers.forEach(clearTimeout)
  timers = []
}

function later(ms: number, run: () => void): void {
  timers.push(setTimeout(run, ms))
}

watch(
  () => props.text,
  (text) => {
    clearTimers()
    copied.value = false
    chars.value = [...pad(text)]
    flips.value = chars.value.map(() => 0)
  }
)

/** Holds "Kopiert" for a moment's length; read raw so reduced motion still leaves time to read it. */
function holdMs(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--duration-print')
  return Number.parseFloat(raw) || 0
}

/** Flips each character to the target, left to right; instant under reduced motion. */
function flipTo(target: string): number {
  const next = [...pad(target)]
  const stagger = motionMs('--stagger-digit')
  const flip = motionMs('--duration-reveal')
  if (flip === 0) {
    chars.value = next
    return 0
  }
  next.forEach((char, index) => {
    later(index * stagger, () => {
      flips.value[index] += 1
    })
    // The character changes while its flap is edge-on.
    later(index * stagger + flip / 2, () => {
      chars.value[index] = char
    })
  })
  return (next.length - 1) * stagger + flip
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.value ?? props.text)
  } catch {
    toast.error('Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.')
    return
  }
  clearTimers()
  copied.value = true
  const out = flipTo(COPIED)
  later(out + holdMs(), () => {
    copied.value = false
    flipTo(props.text)
  })
}

onBeforeUnmount(clearTimers)
</script>

<template>
  <span class="inline-flex">
    <button
      type="button"
      :title="label"
      :aria-label="`${label}: ${text}`"
      class="-mx-1 inline-flex cursor-copy rounded-xs px-1 font-mono whitespace-pre transition-colors duration-hover ease-out hover:bg-hover hover:text-ink"
      @click="copy"
    >
      <span
        v-for="(char, index) in chars"
        :key="`${index}-${flips[index]}`"
        class="char"
        :class="flips[index] > 0 && 'flip'"
        aria-hidden="true"
        >{{ char }}</span
      >
    </button>
    <span class="sr-only" role="status">{{ copied ? COPIED : '' }}</span>
  </span>
</template>

<style scoped>
.char {
  display: inline-block;
}

.flip {
  animation: copy-flap var(--duration-reveal) linear;
}

@keyframes copy-flap {
  50% {
    transform: scaleY(0.1);
  }
}
</style>
