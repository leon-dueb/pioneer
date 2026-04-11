<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    icon: Component
    size?: number
    weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone'
  }>(),
  {
    size: 18,
    weight: 'regular',
  }
)
</script>

<template>
  <component :is="icon" :size="size" :weight="weight" v-bind="$attrs" />
</template>
