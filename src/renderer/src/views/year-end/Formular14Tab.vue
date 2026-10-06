<script setup lang="ts">
import { formatCurrencyWhole } from '../../lib/formatters'
import HelpTooltip from '../../components/ui/HelpTooltip.vue'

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
      <h2 class="text-body font-semibold text-ink">Formular 14 Sektion B</h2>
      <p class="text-small text-ink-2 mt-0.5">Anzeige in ganzen CHF (gerundet)</p>
    </div>

    <div
      v-if="requiresFirstYearSetup"
      class="rounded-md border border-negative/30 bg-negative-wash p-4 text-small text-negative"
    >
      Formular 14 ist gesperrt, bis ein Vorjahres-Snapshot vorhanden ist.
    </div>

    <template v-else>
      <!-- Umsatz -->
      <div class="bg-surface border border-line rounded-md p-4 space-y-2">
        <h3 class="text-small font-semibold text-ink flex items-center gap-1.5">
          Umsatz (Ziffer 1)
          <HelpTooltip
            text="Einnahmen + offene Forderungen Ende Jahr − offene Forderungen Vorjahr. Entspricht dem Rechnungs-Umsatz (Ist-Methode)."
          />
        </h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-small">
            <span class="text-ink-2">1c Einnahmen auf Bankkonto</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(incomeTotal)
            }}</span>
          </div>
          <div class="flex justify-between text-small">
            <span class="text-ink-2">+ Kundenguthaben Ende {{ activeYear }}</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(receivablesEnd)
            }}</span>
          </div>
          <div class="flex justify-between text-small">
            <span class="text-ink-2">- Kundenguthaben Anfang {{ activeYear }}</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(previousReceivablesEnd)
            }}</span>
          </div>
          <div class="flex justify-between text-small font-semibold border-t border-line pt-2">
            <span class="text-ink">Umsatz</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(formularUmsatz)
            }}</span>
          </div>
        </div>
      </div>

      <!-- Bruttogewinn -->
      <div class="bg-surface border border-line rounded-md p-4 space-y-2">
        <h3 class="text-small font-semibold text-ink">Bruttogewinn (Ziffer 3)</h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-small">
            <span class="text-ink-2">Warenaufwand (Ziffer 2)</span>
            <span class="font-mono tabular-nums text-ink">{{ formatCurrencyWhole(0) }}</span>
          </div>
          <div class="flex justify-between text-small font-semibold border-t border-line pt-2">
            <span class="text-ink">Bruttogewinn</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(formularBruttogewinn)
            }}</span>
          </div>
        </div>
      </div>

      <!-- Geschäftsausgaben -->
      <div class="bg-surface border border-line rounded-md p-4 space-y-2">
        <h3 class="text-small font-semibold text-ink">Geschäftsausgaben (Ziffer 4f)</h3>
        <div class="space-y-1.5">
          <div class="flex justify-between text-small">
            <span class="text-ink-2">Laufende Ausgaben brutto</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(deductibleExpensesGross)
            }}</span>
          </div>
          <div class="flex justify-between text-small">
            <span class="text-ink-2 flex items-center gap-1">
              + Abschreibungen
              <HelpTooltip
                text="Lineare Abschreibung auf Anlagevermögen (> CHF 1’000). Volle Jahresabschreibung im Kauf- und Verkaufsjahr, keine Proration."
              />
            </span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(depreciationTotal)
            }}</span>
          </div>
          <div class="flex justify-between text-small">
            <span class="text-ink-2">+/- Lieferantenverbindlichkeiten Differenz</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(supplierPayablesDiff)
            }}</span>
          </div>
          <div class="flex justify-between text-small">
            <span class="text-ink-2 flex items-center gap-1">
              davon Privatanteile (Abzug)
              <HelpTooltip
                text="Anteil der abzugsfähigen Ausgaben der privat genutzt wurde. Z.B. Autokosten mit 20% Privatanteil. Wird von den Geschäftsausgaben abgezogen."
              />
            </span>
            <span class="font-mono tabular-nums text-caution">{{
              formatCurrencyWhole(formularPrivatanteileAbzug)
            }}</span>
          </div>
          <div class="flex justify-between text-small font-semibold border-t border-line pt-2">
            <span class="text-ink">Verbleibende Geschäftsunkosten</span>
            <span class="font-mono tabular-nums text-ink">{{
              formatCurrencyWhole(formularGeschaeftsunkosten)
            }}</span>
          </div>
        </div>
      </div>

      <!-- Gewinn -->
      <div
        class="bg-positive-wash border border-positive/30 rounded-md p-4 flex items-center justify-between"
      >
        <span class="text-body font-semibold text-ink flex items-center gap-1.5">
          Gewinn (Ziffer 5)
          <HelpTooltip
            text="Umsatz − Geschäftsausgaben (nach Abzug Privatanteile). Basis für AHV-Beiträge und Steuererklärung Formular 14."
          />
        </span>
        <span class="text-heading font-semibold text-positive font-mono tabular-nums">{{
          formatCurrencyWhole(formularGewinn)
        }}</span>
      </div>

      <!-- Supplier payables note -->
      <div
        v-if="currentSupplierPayables > 0 || previousSupplierPayables > 0"
        class="rounded-md border border-line/30 bg-hover p-4 text-small text-ink-2"
      >
        In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten Ende {{ activeYear }}
        {{ formatCurrencyWhole(currentSupplierPayables) }} / Ende {{ previousYearRef }}
        {{ formatCurrencyWhole(previousSupplierPayables) }} = Differenz
        {{ formatCurrencyWhole(supplierPayablesDiff) }}.
      </div>
    </template>
  </div>
</template>
