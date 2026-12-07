import { describe, expect, test } from "@jest/globals"
import {
  constFalse,
  constNull,
  constTrue,
  constUndefined,
  constValueOf
} from "@3fv/prelude-ts"

describe("constant functions", () => {
  test("constTrue returns true", () => expect(constTrue()).toBe(true))
  test("constFalse returns false", () => expect(constFalse()).toBe(false))
  test("constNull returns null", () => expect(constNull()).toBeNull())
  test("constUndefined returns undefined", () =>
    expect(constUndefined()).toBeUndefined())
  test("constValueOf returns the given value on every call", () => {
    const value = { a: 1 },
      fn = constValueOf(value)
    expect(fn()).toBe(value)
    expect(fn()).toBe(value)
  })
})
