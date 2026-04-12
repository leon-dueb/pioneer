<script setup lang="ts">
import { PhArrowRight, PhUploadSimple, PhSparkle } from '@phosphor-icons/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/button/Button.vue'
import AlertBox from '../components/ui/AlertBox.vue'
import HelpTooltip from '../components/ui/HelpTooltip.vue'
import StepWizardModal from '../components/ui/StepWizardModal.vue'

const router = useRouter()
const wizardOpen = ref(false)

const intakeSteps = [
  {
    id: 'import',
    title: 'Importieren',
    description: 'Beleg als PDF/Bild hochladen und OCR starten.'
  },
  {
    id: 'review',
    title: 'Felder prüfen',
    description: 'Betrag, Datum, Kategorie und Gegenkonto sauber bestätigen.'
  },
  {
    id: 'finalize',
    title: 'Geführt abschliessen',
    description: 'Validierung prüfen und Buchung final speichern.'
  }
]

const startImportFlow = async () => {
  wizardOpen.value = true
}

const openExpenseCapture = async () => {
  await router.push('/expenses/new')
}

const completeWizard = async () => {
  wizardOpen.value = false
  await router.push('/expenses/new?source=import&wizard=1')
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-6xl mx-auto space-y-6">
    <PageHeader
      title="Beleg/PDF Import"
      :subtitle="`Belege für ${activeYear} in einem geführten Ablauf mit OCR prüfen und erfassen.`"
      eyebrow="Import"
    />

    <AlertBox tone="info" title="Geführter Intake verfügbar">
      Starte den mehrstufigen Ablauf für neue Intakes. Jeder Schritt erklärt, was zu tun ist und warum.
    </AlertBox>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <section class="ui-card rounded-xl border border-border-subtle bg-bg-surface p-6 space-y-3">
        <div class="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
          <PhSparkle :size="16" class="text-accent" aria-hidden="true" />
          Mit OCR importieren
          <HelpTooltip
            title="Intake-Assistent"
            text="Der Assistent führt dich in drei Schritten durch Import, Prüfung und Abschluss."
          />
        </div>
        <p class="text-sm text-text-secondary">
          Lade PDF oder Bild hoch. Pioneer liest Werte vor und du bestätigst sie vor dem Speichern.
        </p>
        <Button class="w-full justify-center" @click="startImportFlow">
          <PhUploadSimple :size="16" aria-hidden="true" />
          Import starten
        </Button>
      </section>

      <section class="ui-card rounded-xl border border-border-subtle bg-bg-surface p-6 space-y-3">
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

    <StepWizardModal
      :open="wizardOpen"
      title="Neuen Intake starten"
      :steps="intakeSteps"
      finish-label="Zum Formular"
      @close="wizardOpen = false"
      @complete="completeWizard"
    >
      <template #default="{ index }">
        <div class="space-y-3">
          <AlertBox v-if="index === 0" tone="info" title="Dateiqualität zählt">
            Für beste OCR-Ergebnisse nutze klare Scans ohne abgeschnittene Ränder.
          </AlertBox>
          <AlertBox v-else-if="index === 1" tone="warning" title="Pflichtfelder prüfen">
            Kontrolliere Betrag, Datum, MwSt und Kategorie vor dem Speichern.
          </AlertBox>
          <AlertBox v-else tone="success" title="Fast fertig">
            Nach dem Abschluss wird die Buchung erstellt und ist sofort in Ausgaben sichtbar.
          </AlertBox>
        </div>
      </template>
    </StepWizardModal>
  </div>
</template>
