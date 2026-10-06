<script setup lang="ts">
// A multi-step flow drawn as a hiking trail ending at a summit (design system: InvoiceTrail).
// The walked line and the flag are positioned from `progress` and `flagIndex` alone, so a later
// motion pass can transition them without touching the markup.
import { computed } from 'vue'

export interface TrailStop {
  id: string
  label: string
}

const props = withDefaults(
  defineProps<{
    stops: TrailStop[]
    /** The furthest stop the user may jump to, as id or index. Defaults to the current stop. */
    reached?: string | number
    /** Summit reached: the whole trail is walked and the flag stands on the last stop. */
    done?: boolean
    /** Accessible name of the step list. */
    label?: string
  }>(),
  { reached: undefined, done: false, label: 'Schritte' }
)

const current = defineModel<string>('current', { required: true })

const count = computed(() => props.stops.length)
const currentIndex = computed(() =>
  Math.max(
    0,
    props.stops.findIndex((stop) => stop.id === current.value)
  )
)
const lastIndex = computed(() => count.value - 1)

const reachedIndex = computed(() => {
  if (props.done) return lastIndex.value
  const raw =
    typeof props.reached === 'number'
      ? props.reached
      : props.reached !== undefined
        ? props.stops.findIndex((stop) => stop.id === props.reached)
        : -1
  return Math.min(lastIndex.value, Math.max(currentIndex.value, raw))
})

const flagIndex = computed(() => (props.done ? lastIndex.value : currentIndex.value))

// 0 … 1 along the line from the first stop's centre to the last one's.
const progress = computed(() =>
  lastIndex.value > 0 ? (props.done ? 1 : currentIndex.value / lastIndex.value) : 0
)

const columns = computed(() => ({ gridTemplateColumns: `repeat(${count.value}, minmax(0, 1fr))` }))
// The line runs between the centres of the outer columns.
const inset = computed(() => `${50 / Math.max(1, count.value)}%`)
const flagLeft = computed(() => `${((flagIndex.value + 0.5) / Math.max(1, count.value)) * 100}%`)

function isWalked(index: number): boolean {
  return props.done || index < currentIndex.value
}

function select(index: number): void {
  if (index > reachedIndex.value) return
  current.value = props.stops[index].id
}
</script>

<template>
  <nav :aria-label="label" class="relative">
    <div class="pointer-events-none absolute top-6 h-4" :style="{ left: inset, right: inset }">
      <span
        class="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dotted border-line-control"
      />
      <span
        class="absolute top-1/2 left-0 h-0.5 -translate-y-1/2 bg-signal"
        :style="{ width: `${progress * 100}%` }"
      />
    </div>

    <span
      class="pointer-events-none absolute top-3 -ml-0.5 text-signal"
      :style="{ left: flagLeft }"
      aria-hidden="true"
    >
      <svg viewBox="28 1 16 16" class="size-4" fill="currentColor">
        <rect x="28" y="1" width="4" height="13" />
        <path d="M32 1 L43 5 L32 9 Z" />
      </svg>
    </span>

    <ol class="relative grid" :style="columns">
      <li v-for="(stop, index) in stops" :key="stop.id" class="flex min-w-0 justify-center">
        <button
          type="button"
          class="group flex min-w-0 flex-col items-center gap-2 rounded-sm px-2 pt-6 pb-1 disabled:cursor-not-allowed"
          :disabled="index > reachedIndex"
          :aria-current="index === currentIndex ? 'step' : undefined"
          @click="select(index)"
        >
          <span class="flex h-4 items-center justify-center" aria-hidden="true">
            <svg
              v-if="index === lastIndex"
              viewBox="0 0 26 18"
              class="h-4 w-6 transition-colors duration-hover ease-out"
              :class="isWalked(index) ? 'text-signal' : 'text-line-control'"
              fill="currentColor"
            >
              <path d="M0 18 L13 0 L26 18 Z" />
            </svg>
            <span
              v-else
              class="size-3 rounded-full border-2 transition-colors duration-hover ease-out"
              :class="
                isWalked(index)
                  ? 'border-signal bg-signal'
                  : index === currentIndex
                    ? 'border-ink bg-canvas'
                    : index <= reachedIndex
                      ? 'border-ink-2 bg-canvas group-hover:border-ink'
                      : 'border-line-control bg-canvas'
              "
            />
          </span>
          <span
            class="text-small transition-colors duration-hover ease-out"
            :class="
              index === currentIndex
                ? 'font-medium text-ink'
                : index <= reachedIndex
                  ? 'text-ink-2 group-hover:text-ink'
                  : 'text-ink-3'
            "
          >
            {{ stop.label }}
          </span>
        </button>
      </li>
    </ol>
  </nav>
</template>
