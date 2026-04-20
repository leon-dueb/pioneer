<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { PhCaretDown, PhCheck, PhPlus, PhMagnifyingGlass } from '@phosphor-icons/vue'

export interface SelectOption {
  value: string | number | null
  label: string
  description?: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    options: SelectOption[]
    placeholder?: string
    searchable?: boolean
    addLabel?: string
    disabled?: boolean
    emptyText?: string
  }>(),
  {
    placeholder: 'Auswählen…',
    searchable: false,
    disabled: false,
    emptyText: 'Keine Einträge',
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void
  (e: 'add'): void
}>()

const open = ref(false)
const searchQuery = ref('')
const containerRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)

const selectedOption = computed(
  () => props.options.find((opt) => opt.value === props.modelValue) ?? null
)

const filteredOptions = computed(() => {
  if (!props.searchable || !searchQuery.value.trim()) return props.options
  const q = searchQuery.value.toLowerCase()
  return props.options.filter((opt) => opt.label.toLowerCase().includes(q))
})

const openDropdown = () => {
  if (props.disabled) return
  open.value = true
  searchQuery.value = ''
  nextTick(() => {
    searchInputRef.value?.focus()
  })
}

const closeDropdown = () => {
  open.value = false
  searchQuery.value = ''
}

const selectOption = (value: string | number | null) => {
  emit('update:modelValue', value)
  closeDropdown()
}

const handleAdd = () => {
  closeDropdown()
  emit('add')
}

const handleClickOutside = (e: MouseEvent) => {
  if (!containerRef.value?.contains(e.target as Node)) closeDropdown()
}

watch(open, (val) => {
  if (val) {
    document.addEventListener('mousedown', handleClickOutside)
  } else {
    document.removeEventListener('mousedown', handleClickOutside)
  }
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside)
})
</script>

<template>
  <div class="relative w-full" ref="containerRef">
    <!-- Trigger button -->
    <button
      type="button"
      @click="open ? closeDropdown() : openDropdown()"
      :disabled="disabled"
      class="inline-flex h-10 items-center gap-2 w-full px-3 py-2 bg-[var(--input-bg)] border rounded-lg text-sm text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      :class="[
        disabled
          ? 'opacity-50 cursor-not-allowed border-[var(--input-border)]'
          : 'cursor-pointer hover:border-border-strong border-[var(--input-border)]',
        open ? 'ring-2 ring-accent border-accent' : '',
      ]"
    >
      <span
        class="flex-1 truncate"
        :class="selectedOption ? 'text-text-primary' : 'text-text-muted'"
      >
        {{ selectedOption?.label ?? placeholder }}
      </span>
      <PhCaretDown
        :size="13"
        class="shrink-0 text-text-muted transition-transform duration-150"
        :class="open ? 'rotate-180' : ''"
      />
    </button>

    <!-- Dropdown -->
    <Transition name="dropdown">
      <div
        v-if="open"
        class="absolute z-50 mt-1 w-full bg-bg-elevated border border-border rounded-lg shadow-lg overflow-hidden"
        style="min-width: 100%"
      >
        <!-- Search input -->
        <div v-if="searchable" class="p-2 border-b border-border">
          <div class="relative">
            <PhMagnifyingGlass
              :size="13"
              class="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
            />
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              placeholder="Suchen…"
              class="w-full pl-7 pr-3 py-1.5 text-sm bg-bg border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-accent text-text-primary placeholder:text-text-muted"
            />
          </div>
        </div>

        <!-- Options -->
        <div class="max-h-56 overflow-y-auto py-1">
          <button
            v-for="option in filteredOptions"
            :key="String(option.value)"
            type="button"
            @click="selectOption(option.value)"
            class="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors hover:bg-bg-hover"
            :class="option.value === modelValue ? 'bg-bg-hover' : ''"
          >
            <PhCheck
              :size="13"
              class="shrink-0 text-accent"
              :class="option.value === modelValue ? 'opacity-100' : 'opacity-0'"
            />
            <div class="flex-1 min-w-0">
              <div class="truncate text-text-primary">{{ option.label }}</div>
              <div v-if="option.description" class="text-xs text-text-muted truncate">
                {{ option.description }}
              </div>
            </div>
          </button>

          <p v-if="filteredOptions.length === 0" class="px-3 py-3 text-sm text-text-muted italic text-center">
            {{ emptyText }}
          </p>
        </div>

        <!-- Add new -->
        <div v-if="addLabel" class="border-t border-border py-1">
          <button
            type="button"
            @click="handleAdd"
            class="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-accent hover:bg-accent-bg transition-colors"
          >
            <PhPlus :size="14" class="shrink-0" />
            <span>{{ addLabel }}</span>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.dropdown-enter-active {
  transition: opacity 0.1s ease, transform 0.1s ease;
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
