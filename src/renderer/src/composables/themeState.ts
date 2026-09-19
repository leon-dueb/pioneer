// Pure, dependency-free decision extracted out of useTheme.ts so it is
// testable without a `localStorage`/`window`/`document` runtime (this
// repo has no jsdom/@vue/test-utils — see tests/main/theme-state.test.ts).
// useTheme.ts imports this rather than defining the logic inline, because
// useTheme.ts itself reads `localStorage` at module scope, which would
// throw immediately if imported into the Node/Electron-main test harness.
//
// Design spec: "Make dark the default only for new settings, without
// silently replacing a saved preference." A brand-new install (no stored
// value at all) defaults to dark, regardless of the OS's own colour-scheme
// preference; an existing saved preference — light OR dark — always wins.
export function resolveInitialTheme(storedTheme: string | null): boolean {
  return storedTheme !== null ? storedTheme === 'dark' : true
}
