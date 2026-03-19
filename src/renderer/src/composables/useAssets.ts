import { ref, type Ref } from 'vue'
import type { Asset } from '../../../shared/types'

export function useAssets(): {
  assets: Ref<Asset[]>
  loading: Ref<boolean>
  load: () => Promise<void>
} {
  const assets = ref<Asset[]>([])
  const loading = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      assets.value = await window.api.assets.list()
    } finally {
      loading.value = false
    }
  }

  // Initial load
  load()

  return { assets, loading, load }
}
