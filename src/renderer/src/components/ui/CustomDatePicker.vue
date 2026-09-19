<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { PhCalendar, PhCaretLeft, PhCaretRight, PhX } from '@phosphor-icons/vue'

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

// Display: YYYY-MM-DD → TT.MM.JJJJ
const displayValue = computed(() => {
  if (!props.modelValue) return ''
  const parts = props.modelValue.split('-')
  if (parts.length !== 3) return props.modelValue
  const [y, m, d] = parts
  return `${d}.${m}.${y}`
})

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
      class="flex h-10 items-center gap-2 w-full px-3 py-2 bg-[var(--input-bg)] border rounded-lg text-sm transition-colors"
      :class="[
        disabled
          ? 'opacity-50 cursor-not-allowed border-[var(--input-border)]'
          : 'cursor-pointer hover:border-border-strong border-[var(--input-border)]',
        open ? 'ring-2 ring-accent border-accent' : ''
      ]"
      @click="openCalendar"
    >
      <span class="flex-1" :class="displayValue ? 'text-text-primary' : 'text-text-muted'">
        {{ displayValue || placeholder }}
      </span>
      <button
        v-if="clearable && modelValue"
        type="button"
        @click.stop="emit('update:modelValue', '')"
        class="text-text-muted hover:text-text-primary transition-colors"
      >
        <PhX :size="13" />
      </button>
      <PhCalendar :size="14" class="text-text-muted shrink-0" />
    </div>

    <!-- Calendar popover -->
    <Transition name="dropdown">
      <div
        v-if="open"
        class="absolute z-50 mt-1 bg-bg-elevated border border-border rounded-lg shadow-lg p-3 w-64 left-0"
      >
        <!-- Month navigation -->
        <div class="flex items-center justify-between mb-3">
          <button
            type="button"
            @click="prevMonth"
            class="p-1.5 rounded-md hover:bg-bg-hover text-text-secondary transition-colors"
          >
            <PhCaretLeft :size="13" />
          </button>
          <span class="text-sm font-medium text-text-primary select-none">
            {{ MONTH_NAMES[viewMonth] }} {{ viewYear }}
          </span>
          <button
            type="button"
            @click="nextMonth"
            class="p-1.5 rounded-md hover:bg-bg-hover text-text-secondary transition-colors"
          >
            <PhCaretRight :size="13" />
          </button>
        </div>

        <!-- Day headers -->
        <div class="grid grid-cols-7 mb-1">
          <span
            v-for="d in DAY_NAMES"
            :key="d"
            class="text-center text-xs text-text-muted py-1 font-medium select-none"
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
              class="w-full aspect-square flex items-center justify-center text-xs rounded-md transition-colors select-none"
              :class="[
                cell.date === modelValue
                  ? 'bg-accent text-accent-ink font-semibold'
                  : cell.date === todayIso
                    ? 'border border-accent text-accent font-medium hover:bg-accent-bg'
                    : 'hover:bg-bg-hover text-text-primary'
              ]"
            >
              {{ cell.day }}
            </button>
            <div v-else />
          </div>
        </div>

        <!-- Today button -->
        <div class="mt-3 pt-2 border-t border-border">
          <button
            type="button"
            @click="goToToday"
            class="w-full text-xs text-center text-accent hover:text-accent-hover py-1 rounded-md hover:bg-accent-bg transition-colors"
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
