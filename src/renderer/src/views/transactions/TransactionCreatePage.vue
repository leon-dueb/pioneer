<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhArrowRight } from '@phosphor-icons/vue'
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

    <section class="bg-surface border border-line-subtle rounded-md rounded-md p-6 space-y-4">
      <p class="text-label text-ink-3">Buchungsauswahl</p>
      <h2 class="text-heading font-semibold text-ink">Was möchtest du erfassen?</h2>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          class="text-left rounded-md border border-line-subtle bg-canvas px-4 py-4 hover:border-line transition-colors"
          @click="navigateTo('/buchung/rechnung/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-small font-semibold text-ink">Rechnung</p>
              <p class="text-label text-ink-2 mt-1">
                Vorlage, Kunde, Rechnungsdaten, Positionen, Prüfung
              </p>
            </div>
            <PhArrowRight :size="16" class="text-ink-3" />
          </div>
        </button>

        <button
          type="button"
          class="text-left rounded-md border border-line-subtle bg-canvas px-4 py-4 hover:border-line transition-colors"
          @click="navigateTo('/buchung/ausgabe/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-small font-semibold text-ink">Ausgabe</p>
              <p class="text-label text-ink-2 mt-1">Beleg/OCR, Details, Zuordnung, Prüfung</p>
            </div>
            <PhArrowRight :size="16" class="text-ink-3" />
          </div>
        </button>

        <button
          type="button"
          class="text-left rounded-md border border-line-subtle bg-canvas px-4 py-4 hover:border-line transition-colors"
          @click="navigateTo('/buchung/privat/neu')"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-small font-semibold text-ink">Privateinlage / Privatentnahme</p>
              <p class="text-label text-ink-2 mt-1">
                Kurzer 3-Schritte-Ablauf mit Richtung, Details und Prüfung
              </p>
            </div>
            <PhArrowRight :size="16" class="text-ink-3" />
          </div>
        </button>
      </div>
    </section>
  </div>
</template>
