import { ref, type Ref } from 'vue'
import type { AssetWithDepreciation } from '../../../shared/types'

export function useAssets(): {
  assets: Ref<AssetWithDepreciation[]>
  loading: Ref<boolean>
  load: () => Promise<void>
} {
  const assets = ref<AssetWithDepreciation[]>([])
  const loading = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      assets.value = (await window.api.assets.list()) as AssetWithDepreciation[]
    } finally {
      loading.value = false
    }
  }

  // Initial load
  load()

  return { assets, loading, load }
}
