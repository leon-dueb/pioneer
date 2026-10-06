<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PhCheckCircle, PhCircle } from '@phosphor-icons/vue'
import Modal from './Modal.vue'
import Button from './button/Button.vue'

interface WizardStep {
  id: string
  title: string
  description: string
}

const props = defineProps<{
  open: boolean
  title: string
  steps: WizardStep[]
  startIndex?: number
  finishLabel?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'complete'): void
  (e: 'step-change', index: number): void
}>()

const currentIndex = ref(0)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      currentIndex.value = Math.min(
        Math.max(props.startIndex ?? 0, 0),
        Math.max(props.steps.length - 1, 0)
      )
    }
  },
  { immediate: true }
)

const currentStep = computed(() => props.steps[currentIndex.value])
const isFirst = computed(() => currentIndex.value === 0)
const isLast = computed(() => currentIndex.value === props.steps.length - 1)

function goNext() {
  if (!isLast.value) {
    currentIndex.value += 1
    emit('step-change', currentIndex.value)
    return
  }
  emit('complete')
}

function goBack() {
  if (isFirst.value) return
  currentIndex.value -= 1
  emit('step-change', currentIndex.value)
}
</script>

<template>
  <Modal :open="open" :title="title" size="lg" @close="emit('close')">
    <template #body>
      <div class="space-y-6">
        <ol class="grid gap-2 sm:grid-cols-3">
          <li
            v-for="(step, index) in steps"
            :key="step.id"
            class="ui-card rounded-xl border p-3 transition-colors"
            :class="
              index === currentIndex ? 'border-accent bg-accent-bg' : 'border-border bg-bg-surface'
            "
          >
            <div class="flex items-start gap-2">
              <component
                :is="index <= currentIndex ? PhCheckCircle : PhCircle"
                :size="16"
                class="mt-0.5 shrink-0"
                :class="index <= currentIndex ? 'text-accent' : 'text-text-muted'"
              />
              <div>
                <p class="ui-label text-sm text-text-primary">{{ step.title }}</p>
                <p class="mt-0.5 text-xs text-text-secondary">{{ step.description }}</p>
              </div>
            </div>
          </li>
        </ol>

        <section class="ui-card rounded-xl border border-border bg-bg-surface p-4 sm:p-5">
          <header class="mb-3">
            <p class="ui-label text-xs uppercase tracking-wide text-text-muted">
              Schritt {{ currentIndex + 1 }} von {{ steps.length }}
            </p>
            <h3 class="ui-section-title mt-1 text-text-primary">{{ currentStep?.title }}</h3>
            <p class="mt-1 text-sm text-text-secondary">{{ currentStep?.description }}</p>
          </header>
          <slot :step="currentStep" :index="currentIndex" />
        </section>
      </div>
    </template>

    <template #footer>
      <Button variant="secondary" :disabled="isFirst" @click="goBack">Zurück</Button>
      <Button @click="goNext">{{ isLast ? finishLabel || 'Abschliessen' : 'Weiter' }}</Button>
    </template>
  </Modal>
</template>
