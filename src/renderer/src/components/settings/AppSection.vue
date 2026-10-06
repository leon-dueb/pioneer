<script setup lang="ts">
import { computed } from 'vue'
import { PhFolder } from '@phosphor-icons/vue'
import { activeYear, updateActiveYear } from '../../composables/useAppState'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Select from '../ui/Select.vue'
import DiagnosticsSection from './DiagnosticsSection.vue'

defineProps<{ folderPath: string }>()
const emit = defineEmits<{ (e: 'change-folder'): void }>()

const yearOptions = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2].map((year) => ({
    value: year,
    label: String(year)
  }))
})

async function changeYear(year: string | number | null): Promise<void> {
  if (year === null || year === '') return
  await updateActiveYear(typeof year === 'number' ? year : parseInt(year, 10))
}
</script>

<template>
  <div class="space-y-8">
    <Field
      label="Aktives Buchungsjahr"
      help="Wirkt sofort, wie die Jahresauswahl in der Seitenleiste."
    >
      <div class="w-40">
        <Select :model-value="activeYear" :options="yearOptions" @update:model-value="changeYear" />
      </div>
    </Field>

    <div class="space-y-4">
      <div>
        <h3 class="text-body font-semibold text-ink">Speicherort</h3>
        <p class="mt-1 text-small text-ink-2">
          Der Ordner mit deiner Buchhaltung. Ein neuer Ordner muss eine gültige accounting.db
          enthalten.
        </p>
      </div>
      <div class="flex items-center gap-4">
        <div
          class="flex h-control min-w-0 flex-1 items-center gap-2 rounded-sm border border-line bg-canvas px-3"
        >
          <PhFolder class="size-icon-dense shrink-0 text-ink-3" aria-hidden="true" />
          <code class="truncate text-small text-ink-2">{{ folderPath }}</code>
        </div>
        <Button variant="danger" @click="emit('change-folder')">Ordner wechseln</Button>
      </div>
    </div>

    <DiagnosticsSection />
  </div>
</template>
