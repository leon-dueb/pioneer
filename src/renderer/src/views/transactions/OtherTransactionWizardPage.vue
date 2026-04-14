<script setup lang="ts">
import { useRouter } from 'vue-router'
import PageHeader from '../../components/PageHeader.vue'
import Button from '../../components/ui/button/Button.vue'

const router = useRouter()
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      title="Weitere Buchungsart"
      subtitle="Dieser Flow ist geplant und wird in einer nächsten Iteration ergänzt."
    >
      <template #actions>
        <Button variant="secondary" @click="router.push('/buchung/neu')">Zurück</Button>
      </template>
    </PageHeader>

    <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-secondary">Coming soon: zusätzliche geführte Buchungsabläufe.</p>
    </section>
  </div>
</template>
