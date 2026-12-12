<script setup lang="ts">
import { formatCurrencyWhole } from '../../lib/formatters'
import FigureRow from './FigureRow.vue'

defineProps<{
  requiresFirstYearSetup: boolean
  incomeTotal: number
  receivablesEnd: number
  previousReceivablesEnd: number
  formularUmsatz: number
  formularBruttogewinn: number
  deductibleExpensesGross: number
  depreciationTotal: number
  disposedAssetsBookValue: number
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
  <section class="flex max-w-measure flex-col gap-6">
    <p v-if="requiresFirstYearSetup" class="text-body text-ink-2">
      Formular 14 lässt sich erst rechnen, wenn der Vorjahres-Snapshot {{ previousYearRef }}
      angelegt ist. Leg ihn unter Prüfen an.
    </p>

    <template v-else>
      <p class="text-small text-ink-2">Formular 14, Sektion B. Beträge in ganzen Franken.</p>

      <div>
        <h3 class="mb-1 text-heading font-semibold text-ink">Umsatz (Ziffer 1)</h3>
        <FigureRow label="1c Einnahmen auf Bankkonto" :amount="incomeTotal" whole />
        <FigureRow :label="`+ Kundenguthaben Ende ${activeYear}`" :amount="receivablesEnd" whole />
        <FigureRow
          :label="`− Kundenguthaben Anfang ${activeYear}`"
          :amount="previousReceivablesEnd"
          whole
        />
        <FigureRow
          label="Umsatz"
          :amount="formularUmsatz"
          whole
          total
          help="Einnahmen + offene Forderungen Ende Jahr − offene Forderungen Vorjahr. Entspricht dem Rechnungs-Umsatz (Ist-Methode)."
        />
      </div>

      <div>
        <h3 class="mb-1 text-heading font-semibold text-ink">Bruttogewinn (Ziffer 3)</h3>
        <FigureRow label="Warenaufwand (Ziffer 2)" :amount="0" whole />
        <FigureRow label="Bruttogewinn" :amount="formularBruttogewinn" whole total />
      </div>

      <div>
        <h3 class="mb-1 text-heading font-semibold text-ink">Geschäftsausgaben (Ziffer 4f)</h3>
        <FigureRow label="Laufende Ausgaben brutto" :amount="deductibleExpensesGross" whole />
        <FigureRow
          label="+ Abschreibungen"
          :amount="depreciationTotal"
          whole
          help="Lineare Abschreibung auf Anlagen über CHF 1’000. Im Kaufjahr zählt die volle Jahresabschreibung, im Verkaufsjahr die Hälfte."
        />
        <FigureRow
          v-if="disposedAssetsBookValue !== 0"
          label="+ Restbuchwert verkaufter Anlagen"
          :amount="disposedAssetsBookValue"
          whole
          help="Was eine verkaufte Anlage nach der letzten Abschreibung noch wert war. Der Verkaufserlös steht bei den Einnahmen; zusammen ergibt sich der Gewinn oder Verlust aus dem Verkauf."
        />
        <FigureRow
          label="± Differenz Lieferantenverbindlichkeiten"
          :amount="supplierPayablesDiff"
          whole
        />
        <FigureRow
          label="− Privatanteile"
          :amount="formularPrivatanteileAbzug"
          whole
          help="Der privat genutzte Teil der abzugsfähigen Ausgaben, zum Beispiel 20 % der Autokosten. Er wird von den Geschäftsausgaben abgezogen."
        />
        <FigureRow
          label="Verbleibende Geschäftsunkosten"
          :amount="formularGeschaeftsunkosten"
          whole
          total
        />
        <p
          v-if="currentSupplierPayables > 0 || previousSupplierPayables > 0"
          class="mt-2 text-small text-ink-3"
        >
          Lieferantenverbindlichkeiten Ende {{ activeYear }}
          {{ formatCurrencyWhole(currentSupplierPayables) }}, Ende {{ previousYearRef }}
          {{ formatCurrencyWhole(previousSupplierPayables) }}.
        </p>
      </div>

      <div>
        <h3 class="mb-1 text-heading font-semibold text-ink">Gewinn (Ziffer 5)</h3>
        <FigureRow
          label="Gewinn"
          :amount="formularGewinn"
          whole
          total
          help="Umsatz − Geschäftsausgaben nach Abzug der Privatanteile. Grundlage für die AHV-Beiträge und Formular 14."
        />
      </div>
    </template>
  </section>
</template>
