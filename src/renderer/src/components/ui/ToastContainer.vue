<script setup lang="ts">
import { useToast } from '../../composables/useToast'
import Toast from './Toast.vue'

const { toasts, remove, pause, resume, runAction } = useToast()
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed bottom-6 right-6 z-[var(--z-toast)] flex flex-col gap-2 items-end"
      aria-label="Benachrichtigungen"
    >
      <TransitionGroup
        enter-active-class="transition-all duration-200 ease-out"
        enter-from-class="opacity-0 translate-x-8"
        enter-to-class="opacity-100 translate-x-0"
        leave-active-class="transition-all duration-150 ease-in"
        leave-from-class="opacity-100 translate-x-0"
        leave-to-class="opacity-0 translate-x-8"
        move-class="transition-all duration-200"
      >
        <Toast
          v-for="toast in toasts"
          :key="toast.id"
          :id="toast.id"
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
