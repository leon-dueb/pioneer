<script setup lang="ts">
import { onMounted } from 'vue'
import Sidebar from './components/Sidebar.vue'
import ToastContainer from './components/ui/ToastContainer.vue'
import { initAppState, runYearChangeoverCheck } from './composables/useAppState'
import { useTheme } from './composables/useTheme'

const { init: initTheme } = useTheme()

onMounted(async () => {
  initTheme()
  await initAppState()
  await runYearChangeoverCheck()
})
</script>

<template>
  <div class="flex h-screen w-screen bg-black overflow-hidden font-sans text-neutral-100">
    <Sidebar />
    <main class="flex-1 h-full overflow-y-auto bg-[#0a0a0a]">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
  <ToastContainer />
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
