import { describe, test } from "@jest/globals"
import {
  getHashCode,
  stringHashCode,
  typeGuard,
  typeOf,
  Vector
} from "@3fv/prelude-ts"
import * as assert from "assert"

describe("typeOf", () => {
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("typeOf number", () => {
    // just checking that the type inference comes up with the proper type.
    // only number has 'toExponential'
    Vector.of<any>(1, "a", 2, 3, "b")
      .filter(typeOf("number"))
      .head()
      .getOrThrow()
      .toExponential(2)
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("typeOf string", () => {
    // just checking that the type inference comes up with the proper type.
    // only string has 'charAt'
    Vector.of<any>(1, "a", 2, 3, "b")
      .filter(typeOf("string"))
      .head()
      .getOrThrow()
      .charAt(2)
  })
})

describe("stringHashCode", () => {
  test("the empty string hashes to 0", () =>
    assert.equal(0, stringHashCode("")))
  test("is stable and distinguishes strings", () => {
    assert.equal(stringHashCode("abc"), stringHashCode("abc"))
    assert.notEqual(stringHashCode("abc"), stringHashCode("abd"))
  })
})

describe("getHashCode", () => {
  test("falsy values hash to 0", () => {
    assert.equal(0, getHashCode(null))
    assert.equal(0, getHashCode(0))
    assert.equal(0, getHashCode(""))
  })
  test("NaN and Infinity hash to 0", () => {
    assert.equal(0, getHashCode(NaN))
    assert.equal(0, getHashCode(Infinity))
  })
  test("integers hash to themselves", () => assert.equal(42, getHashCode(42)))
  test("fractional numbers hash deterministically", () => {
    assert.equal(getHashCode(1.5), getHashCode(1.5))
    assert.ok(Number.isInteger(getHashCode(1.5)))
  })
  test("numbers beyond 32 bits hash deterministically", () => {
    assert.equal(getHashCode(2 ** 40), getHashCode(2 ** 40))
    assert.notEqual(getHashCode(2 ** 40), getHashCode(2 ** 41))
  })
  test("short strings use the string hash", () =>
    assert.equal(stringHashCode("abc"), getHashCode("abc")))
  test("long strings hash like short ones, cached or not", () => {
    const long = "a long string over the cache threshold",
      expected = stringHashCode(long)
    assert.equal(expected, getHashCode(long))
    assert.equal(expected, getHashCode(long))
  })
  test("the long string cache survives being filled", () => {
    const expected: number[] = []
    for (let i = 0; i < 600; i++) {
      expected.push(
        stringHashCode("a long string over the cache threshold " + i)
      )
    }
    for (let i = 0; i < 600; i++) {
      assert.equal(
        expected[i],
        getHashCode("a long string over the cache threshold " + i)
      )
    }
    assert.equal(
      expected[0],
      getHashCode("a long string over the cache threshold 0")
    )
  })
  test("objects without equality hash through their string form", () =>
    assert.equal(stringHashCode("[object Object]"), getHashCode({})))
})

describe("typeGuard", () => {
  test("returns the predicate, narrowing the type", () => {
    /** A circle shape. */
    interface Circle {
      /** The discriminant. */
      kind: "circle"
    }
    /** A square shape. */
    interface Square {
      /** The discriminant. */
      kind: "square"
    }
    const shapes: Array<Circle | Square> = [
        { kind: "circle" },
        { kind: "square" }
      ],
      circles = Vector.ofIterable(shapes).filter(
        typeGuard((s: Circle | Square) => s.kind === "circle", <Circle>{})
      )
    assert.equal(1, circles.length())
  })
})
