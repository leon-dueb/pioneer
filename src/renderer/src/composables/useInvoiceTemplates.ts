import { ref } from 'vue'
import type { Ref } from 'vue'
import type { InvoiceTemplateListItem } from '../../../shared/types'

export function useInvoiceTemplates(): {
  templates: Ref<InvoiceTemplateListItem[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const templates = ref<InvoiceTemplateListItem[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      templates.value = await window.api.invoiceTemplates.list()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unbekannter Fehler'
    } finally {
      loading.value = false
    }
  }

  load()

  return { templates, loading, error, load }
}
