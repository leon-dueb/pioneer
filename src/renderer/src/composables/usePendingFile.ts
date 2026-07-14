import { ref } from 'vue'

// Module-level ref: shared between Sidebar (writer) and ExpenseTransactionWizardPage (reader)
export const pendingDropFile = ref<File | null>(null)
