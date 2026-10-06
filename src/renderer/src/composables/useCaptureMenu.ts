import { ref } from 'vue'
import { PhArrowsLeftRight, PhInvoice, PhTrayArrowDown, PhTrayArrowUp } from '@phosphor-icons/vue'

// The global "Erfassen" menu. The sidebar renders it; ⌘N and the empty states open it.
export const captureMenuOpen = ref(false)

export const captureItems = [
  { label: 'Rechnung', path: '/invoices/new', icon: PhInvoice },
  { label: 'Einnahme', path: '/income/new', icon: PhTrayArrowDown },
  { label: 'Ausgabe', path: '/expenses/new', icon: PhTrayArrowUp },
  { label: 'Privatbuchung', path: '/transactions/private/new', icon: PhArrowsLeftRight }
] as const

export function openCaptureMenu(): void {
  captureMenuOpen.value = true
}
