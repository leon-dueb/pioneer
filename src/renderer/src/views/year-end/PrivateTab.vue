<script setup lang="ts">
import FigureRow from './FigureRow.vue'

defineProps<{
  privateDepositsExplicit: number
  privateDepositsImplicit: number
  privateWithdrawals: number
  privateNetMovement: number
}>()
</script>

<template>
  <section class="max-w-measure">
    <FigureRow label="Privateinlagen" :amount="privateDepositsExplicit" />
    <FigureRow
      label="+ Geschäftsausgaben privat bezahlt"
      :amount="privateDepositsImplicit"
      help="Abzugsfähige Ausgaben, die du von einem Privatkonto bezahlt hast. Sie zählen als Einlage ins Geschäft."
    />
    <FigureRow label="− Privatentnahmen" :amount="privateWithdrawals" />
    <FigureRow label="Netto-Bewegung Privatkonto" :amount="privateNetMovement" total />
  </section>
</template>
