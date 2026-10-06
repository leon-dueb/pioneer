// An invoice's PDF actions (copy, open, reveal, Save As) for the inspector's menu. The documents:*
// IPC resolves the PDF by invoice id (ensureCurrentPdf), so nothing has to be generated first.
import { PhCopy, PhDownloadSimple, PhFilePdf, PhFolderOpen } from '@phosphor-icons/vue'
import type { MenuEntry } from '../ui/Menu.vue'
import { useFeedback } from '../../composables/useFeedback'

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useInvoiceDocuments(): {
  openPdf: (id: number) => Promise<void>
  menuEntries: (id: number) => MenuEntry[]
} {
  const { showSuccess, showError } = useFeedback()

  async function copyPdf(id: number): Promise<void> {
    try {
      await window.api.documents.copyInvoicePdf(id)
      showSuccess('PDF in die Zwischenablage kopiert.')
    } catch (error) {
      showError(`PDF konnte nicht kopiert werden: ${reason(error)}`)
    }
  }

  async function openPdf(id: number): Promise<void> {
    try {
      await window.api.documents.openInvoicePdf(id)
    } catch (error) {
      showError(`PDF konnte nicht geöffnet werden: ${reason(error)}`)
    }
  }

  async function revealPdf(id: number): Promise<void> {
    try {
      await window.api.documents.revealInvoicePdf(id)
    } catch (error) {
      showError(`PDF konnte im Finder nicht angezeigt werden: ${reason(error)}`)
    }
  }

  async function exportPdf(id: number): Promise<void> {
    try {
      // saved: false means the save dialog was cancelled; nothing to report.
      const result = await window.api.documents.exportInvoicePdf(id)
      if (result.saved) showSuccess('PDF gespeichert.')
    } catch (error) {
      showError(`PDF konnte nicht gespeichert werden: ${reason(error)}`)
    }
  }

  function menuEntries(id: number): MenuEntry[] {
    return [
      { label: 'PDF öffnen', icon: PhFilePdf, onSelect: () => void openPdf(id) },
      { label: 'PDF kopieren', icon: PhCopy, onSelect: () => void copyPdf(id) },
      { label: 'Im Finder anzeigen', icon: PhFolderOpen, onSelect: () => void revealPdf(id) },
      { label: 'Speichern unter…', icon: PhDownloadSimple, onSelect: () => void exportPdf(id) }
    ]
  }

  return { openPdf, menuEntries }
}
