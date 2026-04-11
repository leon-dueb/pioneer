<script setup lang="ts">
import { PhArrowRight, PhUploadSimple, PhSparkle } from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/button/Button.vue'

const router = useRouter()

const startImportFlow = async () => {
  await router.push('/expenses/new?source=import')
}

const openExpenseCapture = async () => {
  await router.push('/expenses/new')
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-5xl mx-auto space-y-6">
    <PageHeader
      title="Beleg/PDF Import"
      :subtitle="`Belege für ${activeYear} in einem geführten Ablauf mit OCR prüfen und erfassen.`"
      eyebrow="Import"
    />

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <section class="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-3">
        <div class="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
          <PhSparkle :size="16" class="text-accent" aria-hidden="true" />
          Mit OCR importieren
        </div>
        <p class="text-sm text-text-secondary">
          Lade PDF oder Bild hoch. Pioneer liest Werte vor und du bestätigst sie vor dem Speichern.
        </p>
        <Button class="w-full justify-center" @click="startImportFlow">
          <PhUploadSimple :size="16" aria-hidden="true" />
          Import starten
        </Button>
      </section>

      <section class="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-3">
        <div class="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
          <PhArrowRight :size="16" class="text-text-secondary" aria-hidden="true" />
          Ohne Import erfassen
        </div>
        <p class="text-sm text-text-secondary">
          Springe direkt in die Ausgabenerfassung, falls kein Beleg importiert werden muss.
        </p>
        <Button variant="secondary" class="w-full justify-center" @click="openExpenseCapture">
          Zur Ausgabenerfassung
        </Button>
      </section>
    </div>
  </div>
</template>
