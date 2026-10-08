import { ref, type Ref } from 'vue'
import type { AssetWithDepreciation } from '../../../shared/types'
import { errorMessage } from '../lib/error-message'

export function useAssets(): {
  assets: Ref<AssetWithDepreciation[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const assets = ref<AssetWithDepreciation[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      assets.value = await window.api.assets.list()
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  // Initial load
  load()

  return { assets, loading, error, load }
}
