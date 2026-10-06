import { ref } from 'vue'

// Number of entries the Papierkorb lists (one per deletion batch), shown next to it in the sidebar.
export const trashCount = ref(0)

export async function refreshTrashCount(): Promise<void> {
  try {
    trashCount.value = (await window.api.trash.list()).length
  } catch {
    // The count is a hint; a failed refresh keeps the last known value.
  }
}
