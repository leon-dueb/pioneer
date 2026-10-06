<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { PhCalendar, PhCaretLeft, PhCaretRight, PhX } from '@phosphor-icons/vue'
import { formatDate } from '../../lib/formatters'

const props = withDefaults(
  defineProps<{
    modelValue: string // ISO YYYY-MM-DD or ''
    disabled?: boolean
    placeholder?: string
    clearable?: boolean
  }>(),
  {
    disabled: false,
    placeholder: 'Datum wählen…',
    clearable: false
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const open = ref(false)
const containerRef = ref<HTMLElement | null>(null)

const viewYear = ref(new Date().getFullYear())
const viewMonth = ref(new Date().getMonth()) // 0-11

const todayIso = new Date().toISOString().split('T')[0]

const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
]
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const displayValue = computed(() => (props.modelValue ? formatDate(props.modelValue) : ''))

const calendarDays = computed(() => {
  const year = viewYear.value
  const month = viewMonth.value
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7 // 0=Mo, 6=Su
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const cells: Array<{ date: string | null; day: number | null }> = []
  for (let i = 0; i < firstDow; i++) cells.push({ date: null, day: null })
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month + 1).padStart(2, '0')
    const dd = String(d).padStart(2, '0')
    cells.push({ date: `${year}-${mm}-${dd}`, day: d })
  }
  return cells
})

const prevMonth = () => {
  if (viewMonth.value === 0) {
    viewMonth.value = 11
    viewYear.value--
  } else viewMonth.value--
}
const nextMonth = () => {
  if (viewMonth.value === 11) {
    viewMonth.value = 0
    viewYear.value++
  } else viewMonth.value++
}

const selectDate = (date: string) => {
  emit('update:modelValue', date)
  open.value = false
}

const goToToday = () => {
  const today = new Date()
  viewYear.value = today.getFullYear()
  viewMonth.value = today.getMonth()
  selectDate(todayIso)
}

const openCalendar = () => {
  if (props.disabled) return
  if (props.modelValue) {
    const parts = props.modelValue.split('-').map(Number)
    if (parts[0] && parts[1]) {
      viewYear.value = parts[0]
      viewMonth.value = parts[1] - 1
    }
  }
  open.value = true
}

const handleClickOutside = (e: MouseEvent) => {
  if (!containerRef.value?.contains(e.target as Node)) open.value = false
}

watch(open, (val) => {
  if (val) document.addEventListener('mousedown', handleClickOutside)
  else document.removeEventListener('mousedown', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside)
})
</script>

<template>
  <div class="relative w-full" ref="containerRef">
    <!-- Input trigger -->
    <div
      class="flex h-10 items-center gap-2 w-full px-3 py-2 bg-surface border rounded-md text-small transition-colors"
      :class="[
        disabled
          ? 'opacity-50 cursor-not-allowed border-line-control'
          : 'cursor-pointer hover:border-line-control border-line-control',
        open ? 'ring-2 ring-focus-ring border-signal-text' : ''
      ]"
      @click="openCalendar"
    >
      <span class="flex-1" :class="displayValue ? 'text-ink' : 'text-ink-3'">
        {{ displayValue || placeholder }}
      </span>
      <button
        v-if="clearable && modelValue"
        type="button"
        @click.stop="emit('update:modelValue', '')"
        class="text-ink-3 hover:text-ink transition-colors"
      >
        <PhX :size="13" />
      </button>
      <PhCalendar :size="14" class="text-ink-3 shrink-0" />
    </div>

    <!-- Calendar popover -->
    <Transition name="dropdown">
      <div
        v-if="open"
        class="absolute z-50 mt-1 bg-raised border border-line rounded-md shadow-float p-3 w-64 left-0"
      >
        <!-- Month navigation -->
        <div class="flex items-center justify-between mb-3">
          <button
            type="button"
            @click="prevMonth"
            class="p-1.5 rounded-md hover:bg-hover text-ink-2 transition-colors"
          >
            <PhCaretLeft :size="13" />
          </button>
          <span class="text-small font-medium text-ink select-none">
            {{ MONTH_NAMES[viewMonth] }} {{ viewYear }}
          </span>
          <button
            type="button"
            @click="nextMonth"
            class="p-1.5 rounded-md hover:bg-hover text-ink-2 transition-colors"
          >
            <PhCaretRight :size="13" />
          </button>
        </div>

        <!-- Day headers -->
        <div class="grid grid-cols-7 mb-1">
          <span
            v-for="d in DAY_NAMES"
            :key="d"
            class="text-center text-label text-ink-3 py-1 font-medium select-none"
          >
            {{ d }}
          </span>
        </div>

        <!-- Days grid -->
        <div class="grid grid-cols-7 gap-y-0.5">
          <div v-for="(cell, idx) in calendarDays" :key="idx">
            <button
              v-if="cell.date"
              type="button"
              @click="selectDate(cell.date)"
              class="w-full aspect-square flex items-center justify-center text-label rounded-md transition-colors select-none"
              :class="[
                cell.date === modelValue
                  ? 'bg-signal text-on-signal font-semibold'
                  : cell.date === todayIso
                    ? 'border border-signal-text text-signal-text font-medium hover:bg-signal-wash'
                    : 'hover:bg-hover text-ink'
              ]"
            >
              {{ cell.day }}
            </button>
            <div v-else />
          </div>
        </div>

        <!-- Today button -->
        <div class="mt-3 pt-2 border-t border-line">
          <button
            type="button"
            @click="goToToday"
            class="w-full text-label text-center text-signal-text hover:text-signal-text py-1 rounded-md hover:bg-signal-wash transition-colors"
          >
            Heute
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.dropdown-enter-active {
  transition:
    opacity 0.1s ease,
    transform 0.1s ease;
}
.dropdown-leave-active {
  transition: opacity 0.08s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
