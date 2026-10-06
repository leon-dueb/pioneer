import { inject, provide, type ComputedRef, type InjectionKey } from 'vue'

/** What a Field hands to the control inside it, so label, help and error stay wired up. */
export interface FieldContext {
  labelId: string
  /** The id the label points at. Only the first control that asks gets it. */
  claimId: () => string | undefined
  describedBy: ComputedRef<string | undefined>
  invalid: ComputedRef<boolean>
  required: ComputedRef<boolean>
}

const fieldKey: InjectionKey<FieldContext> = Symbol('field')

export function provideField(context: FieldContext): void {
  provide(fieldKey, context)
}

export function useField(): FieldContext | null {
  return inject(fieldKey, null)
}
