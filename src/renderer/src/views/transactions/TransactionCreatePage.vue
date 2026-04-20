<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhArrowRight, PhClockCounterClockwise } from '@phosphor-icons/vue'
import Button from '../../components/ui/button/Button.vue'
import PageHeader from '../../components/PageHeader.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'

const route = useRoute()
const router = useRouter()

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'invoices') return '/invoices'
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'dashboard') return '/dashboard'
  return '/transactions'
})

const navigateTo = async (path: string) => {
  await router.push({ path, query: { source: source.value } })
}
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      title="Neue Buchung"
      subtitle="Wähle zuerst die Buchungsrichtung. Danach startest du den passenden geführten Ablauf."
    >
      <template #actions>
        <Button variant="secondary" @click="router.push(backTarget)">Zurück</Button>
      </template>
    </PageHeader>

    <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
      <p class="text-xs uppercase tracking-wide text-text-muted">Buchungsauswahl</p>
      <h2 class="text-xl font-semibold text-text-primary">Was möchtest du erfassen?</h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          class="text-left rounded-lg border border-border-subtle bg-bg px-4 py-4 hover:border-border transition-colors"
          @click="navigateTo('/buchung/rechnung/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-text-primary">Rechnung</p>
              <p class="text-xs text-text-secondary mt-1">Vorlage, Kunde, Rechnungsdaten, Positionen, Prüfung</p>
            </div>
            <PhArrowRight :size="16" class="text-text-muted" />
          </div>
        </button>

        <button
          type="button"
          class="text-left rounded-lg border border-border-subtle bg-bg px-4 py-4 hover:border-border transition-colors"
          @click="navigateTo('/buchung/ausgabe/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-text-primary">Ausgabe</p>
              <p class="text-xs text-text-secondary mt-1">Beleg/OCR, Details, Zuordnung, Prüfung</p>
            </div>
            <PhArrowRight :size="16" class="text-text-muted" />
          </div>
        </button>

        <button
          type="button"
          class="text-left rounded-lg border border-border-subtle bg-bg px-4 py-4 hover:border-border transition-colors"
          @click="navigateTo('/buchung/privat/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-text-primary">Privateinlage / Privatentnahme</p>
              <p class="text-xs text-text-secondary mt-1">Kurzer 3-Schritte-Ablauf mit Richtung, Details und Prüfung</p>
            </div>
            <PhArrowRight :size="16" class="text-text-muted" />
          </div>
        </button>

        <div class="rounded-lg border border-dashed border-border-subtle bg-bg px-4 py-4 opacity-75">
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-text-primary">Weitere</p>
              <p class="text-xs text-text-secondary mt-1">Geplant für nächste Ausbaustufe</p>
            </div>
            <PhClockCounterClockwise :size="16" class="text-text-muted" />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
