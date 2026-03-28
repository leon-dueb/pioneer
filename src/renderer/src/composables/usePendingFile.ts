import { ref } from 'vue'

// Module-level ref: shared between Sidebar (writer) and ExpenseEditorPage (reader)
export const pendingDropFile = ref<File | null>(null)
