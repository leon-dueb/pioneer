// NOTE: this file only defines the `test()` registry/`runCases()` runner —
// the actual test files are imported by tests/main/runner.ts.
export type TestCase = {
  name: string
  run: () => void | Promise<void>
}

const cases: TestCase[] = []

export function test(name: string, run: TestCase['run']): void {
  cases.push({ name, run })
}

export async function runCases(filter?: string): Promise<number> {
  const selected = filter ? cases.filter((entry) => entry.name.includes(filter)) : cases

  if (filter && selected.length === 0) {
    console.error(`No test cases match filter: ${filter}`)
    return 1
  }

  let failed = 0
  for (const entry of selected) {
    try {
      await entry.run()
      console.log(`PASS ${entry.name}`)
    } catch (error) {
      failed += 1
      console.error(`FAIL ${entry.name}`)
      console.error(error)
    }
  }

  console.log(`${selected.length - failed}/${selected.length} passed`)
  return failed
}
