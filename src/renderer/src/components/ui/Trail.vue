<script setup lang="ts">
// A multi-step flow drawn as a hiking trail ending at a summit (design system: InvoiceTrail).
// The flag hops to the current stop and the walked line grows behind it; reaching `done` plants
// the flag on the summit. Both move only on a change after mount, and only while `animate` is
// on, so a page can place the trail after loading without a show.
import { computed, ref, watch } from 'vue'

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
    /** Animate the next change of `current` or `done`. Off: the trail moves without motion. */
    animate?: boolean
  }>(),
  { reached: undefined, done: false, label: 'Schritte', animate: true }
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

// The flag's own motion: a hop with a small lift, or the plant on the summit. Bumping `motionRun`
// re-creates the flag so the animation starts over on every move.
const motion = ref<'hop' | 'plant' | null>(null)
const motionRun = ref(0)
watch([flagIndex, () => props.done], ([index, done], [previousIndex, wasDone]) => {
  if (!props.animate) {
    motion.value = null
    return
  }
  if (done && !wasDone) motion.value = 'plant'
  else if (index !== previousIndex) motion.value = 'hop'
  else return
  motionRun.value++
})

function isWalked(index: number): boolean {
  return props.done || index < currentIndex.value
}

function select(index: number): void {
  if (index > reachedIndex.value) return
  current.value = props.stops[index].id
}
</script>

<template>
  <nav :aria-label="label" class="relative" :class="{ 'trail--still': !animate }">
    <div class="pointer-events-none absolute top-6 h-4" :style="{ left: inset, right: inset }">
      <span
        class="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dotted border-line-control"
      />
      <span class="absolute top-1/2 left-0 h-0.5 w-full -translate-y-1/2">
        <span class="trail__walked block size-full bg-signal" :style="{ scale: `${progress} 1` }" />
      </span>
    </div>

    <!-- The flag rides a full-width layer, so a translate in % is a share of the trail; the
         clip keeps the shifted layer from widening the page. -->
    <span class="pointer-events-none absolute inset-x-0 top-3 overflow-x-clip" aria-hidden="true">
      <span class="trail__flag block" :style="{ translate: `${flagLeft} 0` }">
        <svg
          :key="motionRun"
          viewBox="28 1 16 16"
          class="-ml-0.5 size-4 text-signal"
          :class="motion && `trail__flag--${motion}`"
          fill="currentColor"
        >
          <rect x="28" y="1" width="4" height="13" />
          <path d="M32 1 L43 5 L32 9 Z" />
        </svg>
      </span>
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

<style scoped>
.trail__walked {
  transform-origin: left center;
  transition: scale var(--duration-hop) var(--ease-travel);
}

.trail__flag {
  transition: translate var(--duration-hop) var(--ease-travel);
}

.trail--still .trail__walked,
.trail--still .trail__flag {
  transition: none;
}

.trail__flag--hop,
.trail__flag--plant {
  transform-origin: left bottom;
}

.trail__flag--hop {
  animation: trail-hop var(--duration-hop) var(--ease-travel);
}

.trail__flag--plant {
  animation: trail-plant var(--duration-plant) var(--ease-moment);
}

@keyframes trail-hop {
  45% {
    transform: translateY(calc(-1 * var(--space-2))) rotate(-6deg);
  }
}

/* --ease-moment overshoots, so the pole sinks in a touch past rest before it settles. */
@keyframes trail-plant {
  from {
    transform: translateY(calc(-1 * var(--space-4))) rotate(-12deg);
  }
}
</style>
