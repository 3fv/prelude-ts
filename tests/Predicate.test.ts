import { describe, test } from "@jest/globals"
import { Predicate } from "@3fv/prelude-ts"
import * as assert from "assert"

describe("predicate composition", () => {
  test("predicate and composition", () =>
    assert.ok(Predicate.of((x: number) => x > 2).and(x => x < 10)(5)))
  test("predicate and composition 2", () =>
    assert.ok(!Predicate.of((x: number) => x > 2).and(x => x < 10)(11)))
  test("predicate or composition", () =>
    assert.ok(!Predicate.of((x: number) => x < 2).or(x => x > 10)(5)))
  test("predicate or composition 2", () =>
    assert.ok(Predicate.of((x: number) => x < 2).or(x => x > 10)(11)))
  test("predicate negation", () =>
    assert.ok(Predicate.of((x: number) => x < 10).negate()(20)))
  test("predicate allOf", () =>
    assert.ok(
      Predicate.allOf<number>(
        x => x > 10,
        x => x < 20,
        x => x % 2 === 0
      )(14)
    ))
  test("predicate allOf negative", () =>
    assert.ok(
      !Predicate.allOf<number>(
        x => x > 10,
        x => x < 20,
        x => x % 2 === 0
      )(15)
    ))
  test("predicate anyOf", () =>
    assert.ok(
      Predicate.anyOf<number>(
        x => x < 10,
        x => x > 20
      )(4)
    ))
  test("predicate anyOf negative", () =>
    assert.ok(
      !Predicate.anyOf<number>(
        x => x < 10,
        x => x > 20
      )(15)
    ))
  test("predicate noneOf", () =>
    assert.ok(
      !Predicate.noneOf<number>(
        x => x < 10,
        x => x > 20
      )(4)
    ))
  test("predicate noneOf negative", () =>
    assert.ok(
      Predicate.noneOf<number>(
        x => x < 10,
        x => x > 20
      )(15)
    ))
})
