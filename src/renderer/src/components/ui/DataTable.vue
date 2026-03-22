<script setup lang="ts">
import { ref, computed } from 'vue'
import { PhCaretUp, PhCaretDown, PhCaretUpDown } from '@phosphor-icons/vue'

export interface Column {
  key: string
  label: string
  sortable?: boolean
  class?: string
  headerClass?: string
  align?: 'left' | 'right' | 'center'
}

const props = defineProps<{
  columns: Column[]
  data: Record<string, unknown>[]
  emptyText?: string
  loading?: boolean
  rowKey?: string
}>()

const emit = defineEmits<{
  (e: 'row-click', row: Record<string, unknown>): void
  (e: 'sort', key: string, direction: 'asc' | 'desc'): void
}>()

const sortKey = ref<string | null>(null)
const sortDir = ref<'asc' | 'desc'>('asc')

function handleSort(col: Column) {
  if (!col.sortable) return
  if (sortKey.value === col.key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = col.key
    sortDir.value = 'asc'
  }
  emit('sort', sortKey.value!, sortDir.value)
}

function alignClass(col: Column) {
  if (col.align === 'right') return 'text-right'
  if (col.align === 'center') return 'text-center'
  return 'text-left'
}

const isEmpty = computed(() => !props.loading && props.data.length === 0)
</script>

<template>
  <div class="w-full overflow-x-auto">
    <table class="w-full text-sm border-collapse">
      <thead class="sticky top-0 bg-bg-surface z-10">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :class="[
              'px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border',
              alignClass(col),
              col.headerClass,
              col.sortable ? 'cursor-pointer select-none hover:text-text-primary' : '',
            ]"
            @click="handleSort(col)"
            :aria-sort="
              col.sortable && sortKey === col.key
                ? sortDir === 'asc' ? 'ascending' : 'descending'
                : col.sortable ? 'none' : undefined
            "
          >
            <span class="inline-flex items-center gap-1">
              {{ col.label }}
              <template v-if="col.sortable">
                <PhCaretUp
                  v-if="sortKey === col.key && sortDir === 'asc'"
                  :size="12"
                  class="text-accent"
                  aria-hidden="true"
                />
                <PhCaretDown
                  v-else-if="sortKey === col.key && sortDir === 'desc'"
                  :size="12"
                  class="text-accent"
                  aria-hidden="true"
                />
                <PhCaretUpDown
                  v-else
                  :size="12"
                  class="opacity-40"
                  aria-hidden="true"
                />
              </template>
            </span>
          </th>
        </tr>
      </thead>

      <tbody>
        <!-- Loading skeleton -->
        <template v-if="loading">
          <tr v-for="i in 5" :key="i">
            <td
              v-for="col in columns"
              :key="col.key"
              class="px-3 py-3 border-b border-border-subtle"
            >
              <div class="h-4 bg-bg-hover rounded animate-pulse" />
            </td>
          </tr>
        </template>

        <!-- Empty state -->
        <tr v-else-if="isEmpty">
          <td :colspan="columns.length" class="px-3 py-12 text-center text-text-muted">
            {{ emptyText ?? 'Keine Einträge vorhanden' }}
          </td>
        </tr>

        <!-- Data rows -->
        <tr
          v-else
          v-for="(row, rowIndex) in data"
          :key="rowKey ? String(row[rowKey]) : rowIndex"
          class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100 cursor-pointer"
          tabindex="0"
          @click="emit('row-click', row)"
          @keydown.enter="emit('row-click', row)"
          @keydown.space.prevent="emit('row-click', row)"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              'px-3 py-2.5 text-text-primary',
              alignClass(col),
              col.class,
            ]"
          >
            <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]">
              {{ row[col.key] ?? '—' }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
