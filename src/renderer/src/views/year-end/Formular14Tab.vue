<script setup lang="ts">
import { formatCurrencyWhole } from '../../lib/formatters'

defineProps<{
  requiresFirstYearSetup: boolean
  incomeTotal: number
  receivablesEnd: number
  previousReceivablesEnd: number
  formularUmsatz: number
  formularBruttogewinn: number
  deductibleExpensesGross: number
  depreciationTotal: number
  supplierPayablesDiff: number
  formularPrivatanteileAbzug: number
  formularGeschaeftsunkosten: number
  formularGewinn: number
  activeYear: number
  previousYearRef: number
  currentSupplierPayables: number
  previousSupplierPayables: number
}>()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-base font-semibold text-text-primary">Formular 14 Sektion B</h2>
      <p class="text-sm text-text-secondary mt-0.5">Anzeige in ganzen CHF (gerundet)</p>
    </div>

    <div
      v-if="requiresFirstYearSetup"
      class="rounded-lg border border-danger/30 bg-danger-bg p-4 text-sm text-danger"
    >
      Formular 14 ist gesperrt, bis ein Vorjahres-Snapshot vorhanden ist.
    </div>

    <template v-else>
      <!-- Umsatz -->
      <div class="bg-bg-surface border border-border rounded-lg p-4 space-y-2">
        <h3 class="text-sm font-semibold text-text-primary">Umsatz (Ziffer 1)</h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">1c Einnahmen auf Bankkonto</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(incomeTotal) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">+ Kundenguthaben Ende {{ activeYear }}</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(receivablesEnd) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">- Kundenguthaben Anfang {{ activeYear }}</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(previousReceivablesEnd) }}</span>
          </div>
          <div class="flex justify-between text-sm font-semibold border-t border-border pt-2">
            <span class="text-text-primary">Umsatz</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(formularUmsatz) }}</span>
          </div>
        </div>
      </div>

      <!-- Bruttogewinn -->
      <div class="bg-bg-surface border border-border rounded-lg p-4 space-y-2">
        <h3 class="text-sm font-semibold text-text-primary">Bruttogewinn (Ziffer 3)</h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">Warenaufwand (Ziffer 2)</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(0) }}</span>
          </div>
          <div class="flex justify-between text-sm font-semibold border-t border-border pt-2">
            <span class="text-text-primary">Bruttogewinn</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(formularBruttogewinn) }}</span>
          </div>
        </div>
      </div>

      <!-- Geschäftsausgaben -->
      <div class="bg-bg-surface border border-border rounded-lg p-4 space-y-2">
        <h3 class="text-sm font-semibold text-text-primary">Geschäftsausgaben (Ziffer 4f)</h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">Laufende Ausgaben brutto</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(deductibleExpensesGross) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">+ Abschreibungen</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(depreciationTotal) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">+/- Lieferantenverbindlichkeiten Differenz</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(supplierPayablesDiff) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-text-secondary">davon Privatanteile (Abzug)</span>
            <span class="font-mono tabular-nums text-warning">{{ formatCurrencyWhole(formularPrivatanteileAbzug) }}</span>
          </div>
          <div class="flex justify-between text-sm font-semibold border-t border-border pt-2">
            <span class="text-text-primary">Verbleibende Geschäftsunkosten</span>
            <span class="font-mono tabular-nums text-text-primary">{{ formatCurrencyWhole(formularGeschaeftsunkosten) }}</span>
          </div>
        </div>
      </div>

      <!-- Gewinn -->
      <div class="bg-success-bg border border-success/30 rounded-lg p-4 flex items-center justify-between">
        <span class="text-base font-semibold text-text-primary">Gewinn (Ziffer 5)</span>
        <span class="text-xl font-bold text-success font-mono tabular-nums">{{ formatCurrencyWhole(formularGewinn) }}</span>
      </div>

      <!-- Supplier payables note -->
      <div
        v-if="currentSupplierPayables > 0 || previousSupplierPayables > 0"
        class="rounded-lg border border-info/30 bg-info-bg p-4 text-sm text-info"
      >
        In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten Ende {{ activeYear }}
        {{ formatCurrencyWhole(currentSupplierPayables) }} / Ende {{ previousYearRef }}
        {{ formatCurrencyWhole(previousSupplierPayables) }} = Differenz {{ formatCurrencyWhole(supplierPayablesDiff) }}.
      </div>
    </template>
  </div>
</template>
