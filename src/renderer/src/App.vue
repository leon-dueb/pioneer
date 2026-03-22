<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Sidebar from './components/Sidebar.vue'
import AppGate from './components/AppGate.vue'
import ToastContainer from './components/ui/ToastContainer.vue'
import DialogHost from './components/ui/DialogHost.vue'
import { useAppBootstrap } from './composables/useAppBootstrap'
import { useTheme } from './composables/useTheme'

const router = useRouter()
const { init: initTheme } = useTheme()
const {
  state,
  isReady,
  folderPath,
  reason,
  errorMessage,
  busy,
  start,
  retry,
  selectFolder
} = useAppBootstrap()

onMounted(async () => {
  initTheme()
  await start()
  window.appEvents.onNavigate((path) => router.push(path))
})
</script>

<template>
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

  <div
    v-if="isReady"
    class="flex h-screen w-screen bg-bg overflow-hidden font-sans text-text-primary"
  >
    <Sidebar />
    <main class="flex-1 h-full overflow-y-auto bg-bg">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
  <ToastContainer />
  <DialogHost />
</template>

<style>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
