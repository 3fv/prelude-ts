import { WithEquality } from "./comparison.js"

import { ToString } from "./ToString.js"

/**
 * @hidden
 */
export const inspect: unique symbol = Symbol("inspect")
//: require("util").inspect.custom;

/** A value with semantic equality and a hash code. */
// any-boundary: the held values are of any type, chosen by the caller
export interface Value extends ToString {
  /**
   * Two objects are equal if they represent the same value,
   * regardless of whether they are the same object physically
   * in memory.
   */
  equals(other: any & WithEquality): boolean // I experimented with 'this' for the other type but had issues with interfaces

  /**
   * Get a number for that object. Two different values
   * may get the same number, but one value must always get
   * the same number. The formula can impact performance.
   */
  hashCode(): number

  /**
   * Used by the node REPL to display values.
   * Most of the time should be the same as toString()
   */
  [inspect](): string
}
