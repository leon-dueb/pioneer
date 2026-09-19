// Pure decision logic for RecordList.vue's loading/error/empty/filtered-empty
// precedence, extracted so it is testable without a component-rendering
// harness (this repo has no @vue/test-utils/jsdom — see
// tests/main/record-list-state.test.ts). RecordList.vue's template only
// branches on the result of resolveRecordListState(); it holds no
// precedence logic of its own.
export type RecordListProps = {
  loading: boolean
  error: string | null
  empty: boolean
  filteredEmpty: boolean
}

export type RecordListState = 'loading' | 'error' | 'empty' | 'filtered-empty' | 'content'

/**
 * Precedence: loading > error > empty > filtered-empty > content.
 *
 * `empty` (there are zero records at all) wins over `filteredEmpty` (there
 * are records, but the active filter/search hides all of them) when a
 * caller sets both — `empty` is the more fundamental state: with no
 * records to begin with, "the filter matched nothing" isn't the reason the
 * list looks empty, so showing a generic empty state (rather than a
 * "clear filters" prompt that wouldn't help) is correct.
 */
export function resolveRecordListState(props: RecordListProps): RecordListState {
  if (props.loading) return 'loading'
  if (props.error) return 'error'
  if (props.empty) return 'empty'
  if (props.filteredEmpty) return 'filtered-empty'
  return 'content'
}
