<script setup lang="ts">
// The capture moment: a just-saved expense with a receipt prints out of a slot like a thermal
// printer; "Abreissen" files it into the month's receipt tray. It never blocks the list: Esc, a
// click or a key anywhere else files it too, so the receipt always ends up in the tray.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { PhScissors } from '@phosphor-icons/vue'
import type { Transaction } from '../../../../shared/types'
import { prefersReducedMotion } from '../../composables/useReducedMotion'
import { expenseCategory } from '../../lib/expense-list'
import { formatAmount, formatDate } from '../../lib/formatters'
import { monthLabel } from '../../lib/list-state'
import Button from '../ui/Button.vue'

const props = defineProps<{
  expense: Transaction
  /** The tray the receipt flies into, looked up when it is torn off; null fades it in place. */
  target: () => HTMLElement | null
}>()

const emit = defineEmits<{
  /** The receipt reached the tray (or faded); the parent bumps the count and unmounts it. */
  filed: []
}>()

type Phase = 'printing' | 'printed' | 'flying' | 'fading'

const phase = ref<Phase>('printing')
const root = ref<HTMLElement | null>(null)
const paper = ref<HTMLElement | null>(null)
const flight = ref<Record<string, string>>({})

const month = monthLabel(props.expense.date)
const category = expenseCategory(props.expense)
const amount = formatAmount(props.expense.amount)

function finish(): void {
  if (phase.value === 'printing' || phase.value === 'printed') return
  emit('filed')
}

function file(): void {
  if (phase.value === 'flying' || phase.value === 'fading') return
  const tray = props.target()
  const from = paper.value?.getBoundingClientRect()
  const to = tray?.getBoundingClientRect()
  if (prefersReducedMotion() || !from || !to || to.width === 0) {
    phase.value = 'fading'
    if (prefersReducedMotion()) emit('filed')
    return
  }
  flight.value = {
    '--receipt-dx': `${to.left + to.width / 2 - (from.left + from.width / 2)}px`,
    '--receipt-dy': `${to.top + to.height / 2 - (from.top + from.height / 2)}px`
  }
  phase.value = 'flying'
}

function onAnimationEnd(): void {
  if (phase.value === 'printing') phase.value = 'printed'
  else finish()
}

function onPointerDown(event: PointerEvent): void {
  if (!root.value?.contains(event.target as Node)) file()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    // Once it's on its way, Esc belongs to whatever else is open again.
    if (phase.value !== 'printing' && phase.value !== 'printed') return
    event.preventDefault()
    file()
    return
  }
  // Moving focus is not doing something else; typing or a shortcut elsewhere is.
  if (['Tab', 'Shift', 'Meta', 'Control', 'Alt'].includes(event.key)) return
  if (!root.value?.contains(event.target as Node)) file()
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('keydown', onKeydown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown, true)
})

defineExpose({ file })
</script>

<template>
  <div
    ref="root"
    role="region"
    aria-label="Gedruckter Beleg"
    class="pointer-events-none absolute top-row right-4 z-sheet flex w-64 flex-col gap-2"
  >
    <p class="sr-only" aria-live="polite">
      Beleg erfasst: {{ expense.description || 'Ohne Beschreibung' }}, CHF {{ amount }}. Abreissen
      legt ihn unter {{ month }} ab.
    </p>
    <div class="relative">
      <div class="relative z-sticky h-3.5 rounded-sm bg-raised shadow-float" />
      <div
        class="receipt-feed mx-3.5 -mt-1.5"
        :class="
          phase === 'printing' || phase === 'printed' ? 'overflow-hidden' : 'overflow-visible'
        "
      >
        <div
          ref="paper"
          class="receipt-paper bg-paper px-3.5 pt-3.5 pb-6 font-mono text-label text-paper-ink"
          :class="`is-${phase}`"
          :style="flight"
          aria-hidden="true"
          @animationend="onAnimationEnd"
        >
          <div class="flex justify-between gap-2 font-semibold">
            <span>Beleg</span><span class="tabular">Nr. {{ expense.id }}</span>
          </div>
          <div class="mt-1 truncate">{{ expense.description || 'Ohne Beschreibung' }}</div>
          <div class="tabular">{{ formatDate(expense.date) }}</div>
          <div class="my-2 flex items-center gap-1">
            <PhScissors class="size-3 shrink-0" />
            <span class="flex-1 border-t border-dashed border-paper-ink/30" />
          </div>
          <div v-if="category" class="flex justify-between gap-2">
            <span>Kategorie</span><span class="min-w-0 truncate">{{ category }}</span>
          </div>
          <div class="flex justify-between gap-2 font-semibold">
            <span>Total CHF</span><span class="tabular">{{ amount }}</span>
          </div>
          <div class="my-2 border-t border-dashed border-paper-ink/30" />
          <div class="truncate">
            {{ expense.account_name ? `Konto ${expense.account_name}` : 'Noch nicht bezahlt' }}
          </div>
        </div>
      </div>
    </div>
    <div
      v-if="phase === 'printing' || phase === 'printed'"
      class="pointer-events-auto flex justify-end"
    >
      <Button size="sm" @click="file">Abreissen</Button>
    </div>
  </div>
</template>

<style scoped>
/* The paper floats; a drop shadow follows its torn edge where a box shadow would be masked. */
.receipt-feed {
  filter: drop-shadow(
    0 var(--space-1) var(--space-2) color-mix(in srgb, var(--paper-ink) 18%, transparent)
  );
}

/* Only the mask's alpha counts: a straight body and a zigzag tear along the bottom. */
.receipt-paper {
  --receipt-tooth: var(--space-3);
  --receipt-tear: var(--space-2);
  transform: translateY(-100%);
  mask:
    linear-gradient(var(--paper-ink) 0 0) top / 100% calc(100% - var(--receipt-tear)) no-repeat,
    conic-gradient(
        from -45deg at bottom,
        transparent,
        var(--paper-ink) 1deg 89deg,
        transparent 90deg
      )
      bottom / var(--receipt-tooth) var(--receipt-tear) repeat-x;
}

.receipt-paper.is-printing {
  animation: receipt-print var(--duration-print) steps(9, end) forwards;
}

.receipt-paper.is-printed {
  transform: none;
}

.receipt-paper.is-flying {
  transform-origin: center;
  animation: receipt-file var(--duration-travel) var(--ease-travel) forwards;
}

.receipt-paper.is-fading {
  transform: none;
  animation: receipt-fade var(--duration-reveal) var(--ease-out) forwards;
}

@keyframes receipt-print {
  from {
    transform: translateY(-100%);
  }
  to {
    transform: translateY(0);
  }
}

/* A small lift as it comes off the slot, then straight into the tray, shrinking to its size. */
@keyframes receipt-file {
  0% {
    transform: translate(0, 0) rotate(0) scale(1);
  }
  20% {
    transform: translate(0, calc(-1 * var(--space-1))) rotate(-2deg) scale(1);
  }
  100% {
    transform: translate(var(--receipt-dx), var(--receipt-dy)) rotate(8deg) scale(0.08);
  }
}

@keyframes receipt-fade {
  to {
    opacity: 0;
  }
}
</style>
