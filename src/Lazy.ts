import { inspect } from "./Value.js"
import { toStringHelper } from "./toStringUtils.js"

/**
 * Represent a lazily evaluated value. You give a function which
 * will return a value; that function is only called when the value
 * is requested from Lazy, but it will be computed at most once.
 * If the value is requested again, the previously computed result
 * will be returned: Lazy is memoizing.
 */
export class Lazy<T> {
  /** The computation, until it has run. */
  private thunk: (() => T) | undefined
  /** The held value. */
  private value: T | undefined

  /**
   * Creates the instance; callers use the static factories.
   */
  private constructor(thunk: () => T) {
    this.thunk = thunk
  }

  /**
   * Build a Lazy from a computation returning a value.
   * The computation will be called at most once.
   */
  static of<T>(thunk: () => T) {
    return new Lazy(thunk)
  }

  /**
   * Evaluate the value, cache its value, and return it, or return the
   * previously computed value.
   */
  get(): T {
    if (this.thunk) {
      this.value = this.thunk()
      this.thunk = undefined
    }
    return <T>this.value
  }

  /**
   * Returns true if the computation underlying this Lazy was already
   * performed, false otherwise.
   */
  // raw-null-guard: a thunk is unset once it has been evaluated
  isEvaluated(): boolean {
    return this.thunk === undefined
  }

  /**
   * Return a new lazy where the element was transformed
   * by the mapper function you give.
   */
  map<U>(mapper: (v: T) => U): Lazy<U> {
    return new Lazy(() => mapper(this.get()))
  }

  /**
   * Get a human-friendly string representation of that value.
   */
  toString(): string {
    return this.isEvaluated()
      ? `Lazy(${toStringHelper(this.get())})`
      : "Lazy(?)"
  }

  /**
   * Used by the node REPL to display values.
   * Most of the time should be the same as toString()
   */
  [inspect](): string {
    return this.toString()
  }
}
