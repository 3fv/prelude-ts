/** Returns `value` as it is: the callback for tests that pass elements through unchanged. */
export function identity<T>(value: T): T {
  return value
}
