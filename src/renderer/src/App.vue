<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { TooltipProvider } from 'reka-ui'
import Sidebar from './components/Sidebar.vue'
import AppGate from './components/AppGate.vue'
import ToastContainer from './components/ui/ToastContainer.vue'
import DialogHost from './components/ui/DialogHost.vue'
import { useAppBootstrap } from './composables/useAppBootstrap'
import { useTheme } from './composables/useTheme'
import { installShortcuts } from './composables/useShortcuts'

const router = useRouter()
const { init: initTheme } = useTheme()
const { state, isReady, folderPath, reason, errorMessage, busy, start, retry, selectFolder } =
  useAppBootstrap()

onMounted(async () => {
  initTheme()
  installShortcuts()
  await start()
  window.appShell.onNavigate((path) => router.push(path))
})
</script>

<template>
  <TooltipProvider>
    <AppGate
      :open="!isReady"
      :state="state"
      :busy="busy"
      :error-message="errorMessage"
      :reason="reason"
      :folder-path="folderPath"
      @retry="retry"
      @select-folder="selectFolder"
    />

    <div v-if="isReady" class="flex h-screen w-screen bg-canvas overflow-hidden font-sans text-ink">
      <Sidebar />
      <main class="flex-1 h-full overflow-y-auto bg-canvas">
        <router-view v-slot="{ Component, route }">
          <transition name="fade" mode="out-in">
            <!-- Keyed by path: /invoices/5/edit → /invoices/new must mount a fresh editor. -->
            <component :is="Component" :key="route.path" />
          </transition>
        </router-view>
      </main>
    </div>
    <ToastContainer />
    <DialogHost />
  </TooltipProvider>
</template>

<style>
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--duration-hover) var(--ease-out);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
