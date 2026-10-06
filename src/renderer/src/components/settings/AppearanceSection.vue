<script setup lang="ts">
import { useTheme } from '../../composables/useTheme'
import type { ThemeMode } from '../../composables/themeState'
import Field from '../ui/Field.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

const { mode, setMode } = useTheme()

const options: { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Dunkel' },
  { value: 'light', label: 'Hell' },
  { value: 'system', label: 'System' }
]
</script>

<template>
  <Field label="Farbschema" help="«System» folgt der Einstellung deines Macs.">
    <SegmentedControl :model-value="mode" :options="options" @update:model-value="setMode" />
  </Field>
</template>
