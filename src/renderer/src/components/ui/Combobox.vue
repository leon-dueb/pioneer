<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport
} from 'reka-ui'
import { PhCaretDown, PhCheck, PhPlus } from '@phosphor-icons/vue'
import type { SelectOption } from './Select.vue'
import { useField } from './field'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    options: SelectOption[]
    placeholder?: string
    disabled?: boolean
    error?: boolean
    /** Renders a last "+ addLabel" row that emits `add` instead of selecting. */
    addLabel?: string
    emptyText?: string
  }>(),
  {
    placeholder: 'Auswählen…',
    disabled: false,
    error: false,
    addLabel: undefined,
    emptyText: 'Keine Treffer'
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void
  (e: 'add'): void
}>()

const ADD_KEY = '__add'

// reka items need non-empty string values; null, '' and numbers are real
// option values here, so each value gets a stable string key.
const keyOf = (value: string | number | null): string =>
  value === null ? 'null' : `${typeof value}:${value}`

const open = ref(false)
// What the user typed since opening. The input shows the selected label
// otherwise, which must not filter the list.
const query = ref('')
const inputText = ref('')

const selected = computed(() => props.options.find((opt) => opt.value === props.modelValue) ?? null)
const selectedKey = computed(() => (selected.value ? keyOf(selected.value.value) : ''))

const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('de-CH')
  if (!q) return props.options
  return props.options.filter((opt) => opt.label.toLocaleLowerCase('de-CH').includes(q))
})

watch(
  () => selected.value?.label,
  (label) => {
    if (!open.value) inputText.value = label ?? ''
  },
  { immediate: true }
)

const inputRef = ref<InstanceType<typeof ComboboxInput> | null>(null)

watch(open, async (isOpen) => {
  if (!isOpen) {
    query.value = ''
    inputText.value = selected.value?.label ?? ''
    return
  }
  // Opened by a click rather than by typing: select the label so typing replaces it.
  if (!query.value) {
    await nextTick()
    const el = inputRef.value?.$el as HTMLInputElement | undefined
    el?.select()
  }
})

function onUpdate(key: unknown) {
  const option = props.options.find((opt) => keyOf(opt.value) === key)
  if (option) emit('update:modelValue', option.value)
}

function onInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
}

function onAdd(event: Event) {
  event.preventDefault()
  open.value = false
  emit('add')
}

const field = useField()
const fieldId = field?.claimId()
const invalid = computed(() => props.error || !!field?.invalid.value)
</script>

<template>
  <ComboboxRoot
    v-model:open="open"
    :model-value="selectedKey"
    :disabled="disabled"
    ignore-filter
    open-on-click
    :reset-search-term-on-blur="false"
    :reset-search-term-on-select="false"
    @update:model-value="onUpdate"
  >
    <!-- The ring goes on the whole field, not on the bare input inside it. -->
    <ComboboxAnchor
      class="flex h-control w-full min-w-0 items-center rounded-sm border bg-surface transition-colors duration-hover ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring has-disabled:cursor-not-allowed has-disabled:opacity-50"
      :class="invalid ? 'border-negative' : 'border-line-control'"
    >
      <ComboboxInput
        ref="inputRef"
        v-model="inputText"
        v-bind="$attrs"
        :placeholder="placeholder"
        :id="fieldId ?? ($attrs.id as string | undefined)"
        :aria-invalid="invalid || undefined"
        :aria-describedby="field?.describedBy.value"
        :aria-required="field?.required.value || undefined"
        class="h-full min-w-0 flex-1 bg-transparent pl-3 outline-none text-body text-ink placeholder:text-ink-3 disabled:cursor-not-allowed"
        @input="onInput"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <ComboboxTrigger
        tabindex="-1"
        aria-label="Liste öffnen"
        class="flex h-full shrink-0 items-center px-2 text-ink-3 disabled:cursor-not-allowed"
      >
        <PhCaretDown class="size-icon-dense" aria-hidden="true" />
      </ComboboxTrigger>
    </ComboboxAnchor>

    <ComboboxPortal>
      <ComboboxContent
        position="popper"
        :side-offset="4"
        class="z-popover max-h-(--reka-combobox-content-available-height) min-w-(--reka-combobox-trigger-width) overflow-hidden rounded-md bg-raised shadow-float"
      >
        <ComboboxViewport class="max-h-72 py-1">
          <ComboboxItem
            v-for="option in filtered"
            :key="keyOf(option.value)"
            :value="keyOf(option.value)"
            :text-value="option.label"
            :disabled="option.disabled"
            class="flex min-h-row cursor-default items-center gap-2 px-3 py-2 text-body text-ink outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-hover"
          >
            <span class="flex size-icon-dense shrink-0 items-center justify-center">
              <ComboboxItemIndicator as-child>
                <PhCheck class="size-icon-dense text-ink" aria-hidden="true" />
              </ComboboxItemIndicator>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate">{{ option.label }}</span>
              <span v-if="option.description" class="block truncate text-label text-ink-3">
                {{ option.description }}
              </span>
            </span>
          </ComboboxItem>

          <p v-if="filtered.length === 0" class="flex h-row items-center px-3 text-body text-ink-3">
            {{ emptyText }}
          </p>

          <template v-if="addLabel">
            <div class="my-1 border-t border-line" role="separator" />
            <ComboboxItem
              :value="ADD_KEY"
              :text-value="addLabel"
              class="flex h-row cursor-default items-center gap-2 px-3 text-body text-ink outline-none select-none data-highlighted:bg-hover"
              @select="onAdd"
            >
              <PhPlus class="size-icon-dense shrink-0 text-ink-2" aria-hidden="true" />
              <span class="truncate">{{ addLabel }}</span>
            </ComboboxItem>
          </template>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>
