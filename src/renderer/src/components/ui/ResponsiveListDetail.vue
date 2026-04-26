<script setup lang="ts">
import SidePanel from './SidePanel.vue'

defineProps<{
  isWide: boolean
  panelOpen: boolean
  panelTitle: string
  desktopTitle: string
  hasSelection: boolean
  emptyText: string
}>()

const emit = defineEmits<{
  (e: 'close-panel'): void
}>()
</script>

<template>
  <div class="table-detail-grid flex-1 min-h-0">
    <div class="min-h-0 flex flex-col">
      <slot name="list" />
    </div>

    <aside class="detail-desktop">
      <div class="detail-shell">
        <div class="detail-head">
          <div class="detail-head-title">
            <slot name="desktop-head">{{ desktopTitle }}</slot>
          </div>
          <div class="detail-head-actions">
            <slot name="desktop-head-actions" />
          </div>
        </div>
        <div class="detail-body">
          <slot v-if="hasSelection" name="desktop-detail" />
          <div
            v-else
            class="h-full flex items-center justify-center text-sm text-text-muted px-6 text-center"
          >
            {{ emptyText }}
          </div>
        </div>
      </div>
    </aside>

    <SidePanel :open="!isWide && panelOpen" :title="panelTitle" @close="emit('close-panel')">
      <slot name="mobile-detail" />
    </SidePanel>
  </div>
</template>

<style scoped>
.table-detail-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-desktop {
  display: none;
}

.detail-shell {
  height: 100%;
  border: 1px solid var(--border-subtle);
  border-radius: 0.5rem;
  background: var(--bg-elevated);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.detail-head {
  height: 56px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}

.detail-head-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.detail-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

@media (min-width: 1440px) {
  .table-detail-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 520px;
    align-items: stretch;
  }

  .detail-desktop {
    display: block;
    min-height: 0;
  }
}
</style>
