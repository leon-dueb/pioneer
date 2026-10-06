<script setup lang="ts">
import { computed, useSlots, type Component } from 'vue'
import {
  PhCheck,
  PhPencilSimple,
  PhTrash,
  PhTrayArrowUp,
  PhTrayArrowDown,
  PhArrowsLeftRight,
  PhSuitcase,
  PhUser
} from '@phosphor-icons/vue'
import Badge from './Badge.vue'
import IconButton from './IconButton.vue'

const props = withDefaults(
  defineProps<{
    title: string
    amountLabel: string
    dateLabel: string
    statusLabel: string
    statusVariant?: 'success' | 'danger' | 'warning' | 'info' | 'neutral'
    direction?: 'in' | 'out' | 'neutral'
    categoryTag?: string | null
    projectTag?: string | null
    accountType?: 'business' | 'private' | null
    attachmentDisabled?: boolean
    editActive?: boolean
  }>(),
  {
    statusVariant: 'neutral',
    direction: 'neutral',
    categoryTag: null,
    projectTag: null,
    accountType: null,
    attachmentDisabled: false,
    editActive: false
  }
)

const emit = defineEmits<{
  (e: 'open-attachment'): void
  (e: 'edit'): void
  (e: 'delete'): void
}>()

const slots = useSlots()

const hasAddon = computed(() => !!slots.addon)

const directionIcon = computed<Component>(() => {
  if (props.direction === 'in') return PhTrayArrowUp
  if (props.direction === 'out') return PhTrayArrowDown
  return PhArrowsLeftRight
})

const accountIcon = computed<Component | null>(() => {
  if (props.accountType === 'private') return PhUser
  if (props.accountType === 'business') return PhSuitcase
  return null
})
</script>

<template>
  <div class="p-6 space-y-5">
    <div class="flex items-start justify-between gap-3">
      <slot name="title">
        <h3 class="text-base font-semibold text-text-primary truncate">{{ title }}</h3>
      </slot>
      <div class="inline-flex items-center gap-0.5 shrink-0">
        <IconButton
          :icon="props.editActive ? PhCheck : PhPencilSimple"
          :label="props.editActive ? 'Speichern' : 'Bearbeiten'"
          :variant="props.editActive ? 'primary' : 'default'"
          @click="emit('edit')"
        />
        <IconButton :icon="PhTrash" label="Löschen" variant="danger" @click="emit('delete')" />
      </div>
    </div>

    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <slot name="amount">
          <div class="flex items-center gap-2">
            <component :is="directionIcon" :size="18" class="text-text-muted shrink-0" />
            <span class="text-3xl font-bold tabular-nums text-text-primary leading-tight">{{
              amountLabel
            }}</span>
          </div>
        </slot>
      </div>
      <div class="text-xs text-text-muted tabular-nums shrink-0 pt-1">{{ dateLabel }}</div>
    </div>

    <slot name="meta">
      <div class="flex flex-wrap items-center gap-2">
        <Badge :variant="statusVariant">{{ statusLabel }}</Badge>
        <Badge v-if="categoryTag" variant="neutral">{{ categoryTag }}</Badge>
        <Badge v-if="projectTag" variant="neutral">{{ projectTag }}</Badge>
        <Badge v-if="accountIcon" variant="neutral">
          <component :is="accountIcon" :size="13" />
        </Badge>
      </div>
    </slot>

    <div class="border-t border-border-subtle" />

    <template v-if="hasAddon">
      <slot name="addon" />
      <div class="border-t border-border-subtle" />
    </template>

    <slot name="pdf" />
  </div>
</template>
