/**
 * Asserts that year is an integer in the range [2000, 2100].
 */
export function assertYear(year: number): void {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error(`Invalid year: ${year}`)
  }
}

/**
 * Asserts that amount is a finite number greater than zero.
 */
export function assertPositiveAmount(amount: number): void {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Amount must be a positive number, got: ${amount}`)
  }
}

/**
 * Asserts that percent is an integer in the range [1, 100].
 */
export function assertBUP(percent: number): void {
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
    throw new Error(`Business use percent must be an integer between 1 and 100, got: ${percent}`)
  }
}
