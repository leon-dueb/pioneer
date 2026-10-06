<script setup lang="ts">
import { useToast } from '../../composables/useToast'
import Toast from './Toast.vue'

const { toasts, remove, pause, resume, runAction } = useToast()
</script>

<template>
  <Teleport to="body">
    <div
      class="pointer-events-auto fixed right-6 bottom-6 z-toast flex flex-col items-end gap-2"
      aria-label="Benachrichtigungen"
      data-toast-region
    >
      <TransitionGroup
        enter-active-class="transition duration-reveal ease-travel"
        enter-from-class="opacity-0 translate-y-2"
        leave-active-class="transition-opacity duration-hover ease-out"
        leave-to-class="opacity-0"
        move-class="transition-transform duration-reveal ease-travel"
      >
        <Toast
          v-for="toast in toasts"
          :id="toast.id"
          :key="toast.id"
          :type="toast.type"
          :message="toast.message"
          :action="toast.action"
          :action-running="toast.actionRunning"
          @dismiss="remove"
          @run-action="runAction"
          @mouseenter="pause(toast.id)"
          @mouseleave="resume(toast.id)"
        />
      </TransitionGroup>
    </div>
  </Teleport>
</template>
