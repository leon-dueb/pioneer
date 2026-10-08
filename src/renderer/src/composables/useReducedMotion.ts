import { onBeforeUnmount, ref, type Ref } from 'vue'

const QUERY = '(prefers-reduced-motion: reduce)'

/** True right now if the system asks for reduced motion; for one-off checks before animating. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches
}

/** The reduced-motion preference as a ref that follows system changes while mounted. */
export function useReducedMotion(): Ref<boolean> {
  const media = window.matchMedia(QUERY)
  const reduced = ref(media.matches)
  const update = (event: MediaQueryListEvent): void => {
    reduced.value = event.matches
  }
  media.addEventListener('change', update)
  onBeforeUnmount(() => media.removeEventListener('change', update))
  return reduced
}

/** A motion token's duration in milliseconds, e.g. motionMs('--duration-print'); 0 when reduced. */
export function motionMs(token: string): number {
  if (prefersReducedMotion()) return 0
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  const value = Number.parseFloat(raw)
  return Number.isFinite(value)
    ? raw.endsWith('s') && !raw.endsWith('ms')
      ? value * 1000
      : value
    : 0
}
