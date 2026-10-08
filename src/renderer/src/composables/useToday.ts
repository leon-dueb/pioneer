import { readonly, ref, type Ref } from 'vue'
import { todayIso } from '../lib/dates'

// The app stays open for days; derived statuses ("Überfällig", "Fällig bald") must follow the
// calendar. Refreshed whenever the window comes back, which is when anyone looks at it again.
const today = ref(todayIso())
let listening = false

function refresh(): void {
  const now = todayIso()
  if (now !== today.value) today.value = now
}

/** Today's date as YYYY-MM-DD, updated when the window regains focus or becomes visible. */
export function useToday(): Readonly<Ref<string>> {
  if (!listening) {
    listening = true
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refresh()
    })
  }
  refresh()
  return readonly(today)
}
