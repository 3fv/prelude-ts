import { describe, test } from "@jest/globals"
import { Collection } from "@3fv/prelude-ts/Collection"
import { HashMap, WithEquality, Option } from "@3fv/prelude-ts"
import * as assert from "assert"
import { identity } from "./valueUtils"

/**
 * @hidden
 */
export function runTests(
  seqName: string,
  of: <T>(...i: Array<T & WithEquality>) => Collection<T>,
  empty: <T>() => Collection<T>
) {
  describe(seqName + " manipulation", () => {
    test("arrangeBy works, positive case", () =>
      assert.ok(
        HashMap.of<string, string>(["a", "aadvark"], ["b", "baseball"]).equals(
          of("aadvark", "baseball")
            .arrangeBy(x => x[0])
            .getOrThrow()
        )
      ))
    test("arrangeBy works, negative case", () =>
      assert.ok(
        of("aadvark", "aaseball")
          .arrangeBy(x => x[0])
          .isNone()
      ))
    test("arrangeBy works, empty seq", () =>
      assert.ok(
        HashMap.empty<string, string>().equals(
          empty<string>()
            .arrangeBy(x => x[0])
            .getOrThrow()
        )
      ))
    test("groupBy works", () =>
      assert.ok(
        HashMap.empty<number, Collection<number>>()
          .put(0, of(2, 4))
          .put(1, of(1, 3))
          .equals(of(1, 2, 3, 4).groupBy(x => x % 2))
      ))
    test("reduce works", () =>
      assert.equal(
        6,
        of(1, 2, 3)
          .reduce((a, b) => a + b)
          .getOrThrow()
      ))
    test("reduce works on an empty collection", () =>
      assert.ok(
        Option.none<number>().equals(empty<number>().reduce((a, b) => a + b))
      ))
    test("minOn works", () =>
      assert.equal(2, of(2, 3, 4).minOn(identity).getOrThrow()))
    test("minOn works on the empty collection", () =>
      assert.ok(empty<number>().minOn(identity).isNone()))
    test("minBy works", () =>
      assert.equal(
        2,
        of(2, 3, 4)
          .minBy((x, y) => x - y)
          .getOrThrow()
      ))
    test("minBy works on the empty collection", () =>
      assert.ok(
        empty<number>()
          .minBy((x, y) => x - y)
          .isNone()
      ))
    test("maxOn works", () =>
      assert.equal(4, of(2, 3, 4).maxOn(identity).getOrThrow()))
    test("maxOn works on the empty collection", () =>
      assert.ok(empty<number>().maxOn(identity).isNone()))
    test("maxBy works", () =>
      assert.equal(
        4,
        of(2, 3, 4)
          .maxBy((x, y) => x - y)
          .getOrThrow()
      ))
    test("maxBy works on the empty collection", () =>
      assert.ok(
        empty<number>()
          .maxBy((x, y) => x - y)
          .isNone()
      ))
    test("sumOn works", () => assert.equal(6, of(1, 2, 3).sumOn(identity)))
    test("sumOn works on the empty collection", () =>
      assert.equal(0, empty<number>().sumOn(identity)))
  })
}
