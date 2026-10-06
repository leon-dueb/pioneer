<script setup lang="ts">
// The frame every page uses: a header (title, optional back link, actions,
// optional tabs) that doubles as the window's drag region, and a scrolling
// body with the page gutter (or, with `fill`, a body its content scrolls itself).
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { PhArrowLeft } from '@phosphor-icons/vue'
import Button from './Button.vue'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    /** Where the back button leads; leave unset for no back button. */
    back?: RouteLocationRaw
    backLabel?: string
    /** Centre the body in a page-wide column instead of running full-bleed. */
    narrow?: boolean
    /** The body becomes a non-scrolling flex column without vertical padding, for content
     * that scrolls itself (LedgerLayout). */
    fill?: boolean
  }>(),
  {
    subtitle: '',
    back: undefined,
    backLabel: 'Zurück',
    narrow: false,
    fill: false
  }
)

const router = useRouter()
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <header class="page-drag shrink-0 border-b border-line-subtle px-8 pt-6">
      <div class="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div class="flex min-w-0 items-start gap-3">
          <Button
            v-if="back"
            variant="ghost"
            size="sm"
            :icon="PhArrowLeft"
            class="page-no-drag -ml-2"
            @click="router.push(back)"
          >
            {{ backLabel }}
          </Button>
          <div class="min-w-0">
            <h1 class="text-title font-semibold text-ink select-none">{{ title }}</h1>
            <p v-if="subtitle" class="mt-0.5 text-small text-ink-2">{{ subtitle }}</p>
          </div>
        </div>

        <div v-if="$slots.actions" class="page-no-drag flex items-center gap-2">
          <slot name="actions" />
        </div>
      </div>

      <div v-if="$slots.tabs" class="page-no-drag -mb-px">
        <slot name="tabs" />
      </div>
    </header>

    <div :class="['min-h-0 flex-1', fill ? 'flex flex-col' : 'overflow-y-auto']">
      <div
        :class="[
          'px-8',
          fill ? 'flex min-h-0 flex-1 flex-col' : 'py-6',
          narrow && 'mx-auto w-full max-w-page'
        ]"
      >
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-drag {
  -webkit-app-region: drag;
}

.page-no-drag {
  -webkit-app-region: no-drag;
}
</style>
