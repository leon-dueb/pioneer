<script setup lang="ts">
import { computed, ref, useAttrs, watch } from 'vue'
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNext,
  CalendarPrev,
  CalendarRoot,
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger
} from 'reka-ui'
import type { DateValue } from 'reka-ui'
import { CalendarDate, getLocalTimeZone, parseDate, today } from '@internationalized/date'
import { PhCalendarBlank, PhCaretLeft, PhCaretRight, PhX } from '@phosphor-icons/vue'
import { formatDate } from '../../lib/formatters'
import { useField } from './field'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** ISO yyyy-mm-dd, or '' / null for no date. */
    modelValue: string | null | undefined
    disabled?: boolean
    placeholder?: string
    clearable?: boolean
    error?: boolean
  }>(),
  {
    disabled: false,
    placeholder: 'tt.mm.jjjj',
    clearable: false,
    error: false
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

// `class` sizes the field; everything else (aria-*, data-autofocus, id) belongs
// on the input.
const attrs = useAttrs()
const inputAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const open = ref(false)
const fromInput = ref(false)
const fieldRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const display = computed(() => (props.modelValue ? formatDate(props.modelValue) : ''))
const text = ref(display.value)
watch(display, (value) => (text.value = value))

const calendarValue = computed<DateValue | undefined>(() => {
  if (!props.modelValue) return undefined
  try {
    return parseDate(props.modelValue)
  } catch {
    return undefined
  }
})

/** Reads dd.mm.yyyy, d.m.yy, d.m. (this year) and ISO. Null when it isn't a real date. */
function parseTyped(input: string): CalendarDate | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input)
  const swiss = /^(\d{1,2})[./](\d{1,2})[./]?(\d{2}|\d{4})?$/.exec(input)
  let year: number, month: number, day: number
  if (iso) {
    ;[year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  } else if (swiss) {
    day = Number(swiss[1])
    month = Number(swiss[2])
    const y = swiss[3]
    const current = today(getLocalTimeZone()).year
    // Two-digit years within 20 years ahead are this century; older ones (receipts from '99) the last.
    const century = Number(y) <= (current % 100) + 20 ? 2000 : 1900
    year = !y ? current : y.length === 2 ? century + Number(y) : Number(y)
  } else {
    return null
  }
  const date = new CalendarDate(year, month, day)
  // CalendarDate clamps 31.02 to 28.02; a clamped date was not what was typed.
  return date.year === year && date.month === month && date.day === day ? date : null
}

function commitText() {
  const value = text.value.trim()
  if (value === display.value) return
  if (!value) {
    if (props.clearable) emit('update:modelValue', '')
    else text.value = display.value
    return
  }
  const date = parseTyped(value)
  if (date) {
    emit('update:modelValue', date.toString())
    text.value = formatDate(date.toString())
  } else {
    text.value = display.value
  }
}

function onCalendarUpdate(date: DateValue | undefined) {
  if (!date) return
  emit('update:modelValue', date.toString())
  open.value = false
}

function openFromInput() {
  if (props.disabled || open.value) return
  fromInput.value = true
  open.value = true
}

function onTriggerClick() {
  fromInput.value = false
}

function pickToday() {
  onCalendarUpdate(today(getLocalTimeZone()))
}

function clear() {
  emit('update:modelValue', '')
  inputRef.value?.focus()
}

function onInteractOutside(event: Event) {
  // Clicks on the field itself keep the calendar open while typing.
  if (fieldRef.value?.contains(event.target as Node)) event.preventDefault()
}

function onCloseAutoFocus(event: Event) {
  event.preventDefault()
  inputRef.value?.focus()
}

const field = useField()
const fieldId = field?.claimId()
const invalid = computed(() => props.error || !!field?.invalid.value)
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverAnchor as-child>
      <!-- The ring goes on the whole field, not on the bare input inside it. -->
      <div
        ref="fieldRef"
        class="flex h-control w-full min-w-0 items-center rounded-sm border bg-surface transition-colors duration-hover ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring"
        :class="[
          invalid ? 'border-negative' : 'border-line-control',
          disabled ? 'cursor-not-allowed opacity-50' : '',
          attrs.class
        ]"
      >
        <input
          ref="inputRef"
          v-bind="inputAttrs"
          v-model="text"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="placeholder"
          :disabled="disabled"
          :id="fieldId ?? ($attrs.id as string | undefined)"
          :aria-invalid="invalid || undefined"
          :aria-describedby="field?.describedBy.value"
          :aria-required="field?.required.value || undefined"
          class="h-full min-w-0 flex-1 bg-transparent pl-3 text-body text-ink tabular outline-none placeholder:text-ink-3 disabled:cursor-not-allowed"
          @click="openFromInput"
          @blur="commitText"
          @keydown.enter="commitText"
          @keydown.down.prevent="openFromInput"
        />
        <button
          v-if="clearable && modelValue && !disabled"
          type="button"
          aria-label="Datum entfernen"
          class="flex h-full shrink-0 items-center px-1 text-ink-3 transition-colors duration-hover hover:text-ink"
          @click="clear"
        >
          <PhX class="size-icon-dense" aria-hidden="true" />
        </button>
        <PopoverTrigger
          :disabled="disabled"
          aria-label="Kalender öffnen"
          class="flex h-full shrink-0 items-center rounded-sm pr-3 pl-1 text-ink-3 transition-colors duration-hover hover:text-ink disabled:cursor-not-allowed"
          @click="onTriggerClick"
        >
          <PhCalendarBlank class="size-icon-dense" aria-hidden="true" />
        </PopoverTrigger>
      </div>
    </PopoverAnchor>

    <PopoverPortal>
      <PopoverContent
        align="start"
        :side-offset="4"
        class="z-popover rounded-md bg-raised p-3 shadow-float"
        @open-auto-focus.prevent
        @close-auto-focus="onCloseAutoFocus"
        @interact-outside="onInteractOutside"
      >
        <CalendarRoot
          v-slot="{ grid }"
          :model-value="calendarValue"
          :default-placeholder="calendarValue"
          locale="de-CH"
          :week-starts-on="1"
          fixed-weeks
          prevent-deselect
          :initial-focus="!fromInput"
          @update:model-value="onCalendarUpdate"
        >
          <CalendarHeader class="mb-2 flex items-center justify-between">
            <CalendarPrev
              aria-label="Vorheriger Monat"
              class="flex size-8 items-center justify-center rounded-sm text-ink-2 transition-colors duration-hover hover:bg-hover hover:text-ink"
            >
              <PhCaretLeft class="size-icon-dense" aria-hidden="true" />
            </CalendarPrev>
            <CalendarHeading class="text-body font-semibold text-ink" />
            <CalendarNext
              aria-label="Nächster Monat"
              class="flex size-8 items-center justify-center rounded-sm text-ink-2 transition-colors duration-hover hover:bg-hover hover:text-ink"
            >
              <PhCaretRight class="size-icon-dense" aria-hidden="true" />
            </CalendarNext>
          </CalendarHeader>

          <CalendarGrid v-for="month in grid" :key="month.value.toString()" class="border-collapse">
            <CalendarGridHead>
              <CalendarGridRow class="flex">
                <CalendarHeadCell
                  v-for="day in WEEKDAYS"
                  :key="day"
                  class="flex size-8 items-center justify-center text-label font-medium text-ink-3"
                >
                  {{ day }}
                </CalendarHeadCell>
              </CalendarGridRow>
            </CalendarGridHead>
            <CalendarGridBody>
              <CalendarGridRow
                v-for="(week, index) in month.rows"
                :key="`week-${index}`"
                class="flex"
              >
                <CalendarCell v-for="date in week" :key="date.toString()" :date="date" class="p-0">
                  <CalendarCellTrigger
                    :day="date"
                    :month="month.value"
                    class="flex size-8 items-center justify-center rounded-sm text-small text-ink tabular transition-colors duration-hover outline-offset-0 hover:bg-hover data-outside-view:text-ink-3 data-today:ring-1 data-today:ring-line-control data-today:ring-inset data-selected:bg-ink data-selected:font-semibold data-selected:text-canvas"
                  />
                </CalendarCell>
              </CalendarGridRow>
            </CalendarGridBody>
          </CalendarGrid>
        </CalendarRoot>

        <div class="mt-2 border-t border-line pt-2">
          <button
            type="button"
            class="flex h-control-sm w-full items-center justify-center rounded-sm text-small text-ink-2 transition-colors duration-hover hover:bg-hover hover:text-ink"
            @click="pickToday"
          >
            Heute wählen
          </button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
