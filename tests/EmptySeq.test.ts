import { describe, test } from "@jest/globals"
import {
  HashMap,
  inspect,
  LinkedList,
  Option,
  Stream,
  Vector
} from "@3fv/prelude-ts"
import * as assert from "assert"
import { identity } from "./helpers/valueUtils"

/** The creation functions of one collection type under test. */
// any-boundary: the test passes values outside the declared types to check the runtime behaviour
interface Factory {
  /** The collection's name. */
  name: string
  /** Creates a collection of the elements. */
  of: (...xs: any[]) => any
  /** Creates an empty collection. */
  empty: () => any
}

/** The factories of every sequence type. */
// any-boundary: the test passes values outside the declared types to check the runtime behaviour
const factories: Factory[] = [
  {
    name: "LinkedList",
    of: <T>(...xs: T[]) => LinkedList.of(...(xs as any[])),
    empty: () => LinkedList.empty<any>()
  },
  { name: "Stream", of: Stream.of, empty: Stream.empty }
]

describe.each(factories)("the empty $name", ({ of, empty }) => {
  const e = empty()

  test("iteration", () => assert.deepEqual([], Array.from(e)))
  test("asX returns itself", () => {
    assert.equal(e, e.asLinkedList ? e.asLinkedList() : e.asStream())
  })
  test("hasTrueEquality", () => assert.ok(e.hasTrueEquality()))
  test("pluck", () => assert.ok(e.pluck("a").isEmpty()))
  test("get and find", () => {
    assert.ok(e.get(0).isNone())
    assert.ok(e.find(() => true).isNone())
  })
  test("take and drop variants stay empty", () => {
    assert.equal(
      e,
      e.takeWhile(() => true)
    )
    assert.equal(
      e,
      e.takeRightWhile(() => true)
    )
    assert.equal(
      e,
      e.dropWhile(() => true)
    )
    assert.equal(e, e.dropRight(2))
    assert.equal(
      e,
      e.dropRightWhile(() => true)
    )
  })
  test("folds return the zero", () => {
    assert.equal(
      1,
      e.fold(1, (a: number, b: number) => a + b)
    )
    assert.equal(
      2,
      e.foldLeft(2, (a: number, b: number) => a + b)
    )
    assert.equal(
      3,
      e.foldRight(3, (a: number, b: number) => a + b)
    )
  })
  test("zips are empty", () => {
    assert.ok(e.zip([1, 2]).isEmpty())
    assert.ok(e.zipWithIndex().isEmpty())
  })
  test("span, splitAt and partition give empties", () => {
    for (const [a, b] of [
      e.span(() => true),
      e.splitAt(2),
      e.partition(() => true)
    ]) {
      assert.ok(a.isEmpty())
      assert.ok(b.isEmpty())
    }
  })
  test("shuffle, sort and forEach", () => {
    assert.ok(e.shuffle().isEmpty())
    assert.ok(e.sortBy(() => 0).isEmpty())
    assert.ok(e.sortOn(identity).isEmpty())
    assert.ok(e.sortOn(identity, { desc: identity }).isEmpty())
    assert.equal(
      e,
      e.forEach(() => {})
    )
  })
  test("mapOption and flatMap", () => {
    assert.ok(e.mapOption((x: number) => Option.of(x)).isEmpty())
    assert.ok(e.flatMap((x: number) => of(x)).isEmpty())
  })
  test("conversions", () => {
    assert.equal("", e.mkString(", "))
    assert.ok(e.toVector().isEmpty())
    assert.ok(e.toMap((x: number) => [x, x]).isEmpty())
    assert.ok(e.toMap((x: number) => [x, x]).equals(HashMap.empty()))
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("transform", () =>
    assert.equal(
      0,
      e.transform((x: any) => x.length())
    ))
  test("equals", () => {
    assert.ok(e.equals(empty()))
    assert.ok(!e.equals(of(1)))
    assert.ok(!e.equals(null))
    assert.ok(!e.equals({}))
  })
  test("hashCode and inspect", () => {
    assert.equal(1, e.hashCode())
    assert.equal(e.toString(), e[inspect]())
  })
})

describe.each(factories)("the non-empty $name", ({ of }) => {
  const l = of(1, 2, 3)

  test("asX returns itself", () =>
    assert.equal(l, l.asLinkedList ? l.asLinkedList() : l.asStream()))
  test("conversions", () => {
    assert.ok(Vector.of(1, 2, 3).equals(l.toVector()))
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("transform", () =>
    assert.equal(
      3,
      l.transform((x: any) => x.length())
    ))
  test("pluck", () =>
    assert.deepEqual([1, 2], of({ a: 1 }, { a: 2 }).pluck("a").toArray()))
  test("equals compares element by element", () => {
    assert.ok(l.equals(l))
    assert.ok(l.equals(of(1, 2, 3)))
    assert.ok(!l.equals(of(1, 2, 4)))
    assert.ok(!l.equals(of(1, 2)))
    assert.ok(!l.equals(null))
    assert.ok(!l.equals({}))
  })
  test("equals terminates on undefined elements", () => {
    assert.ok(of(undefined, 1).equals(of(undefined, 1)))
    assert.ok(!of(undefined, 1).equals(of(1, undefined)))
    assert.ok(!of(1, undefined).equals(of(undefined, 1)))
  })
  test("hashCode follows the content", () => {
    assert.equal(l.hashCode(), of(1, 2, 3).hashCode())
    assert.notEqual(l.hashCode(), of(3, 2, 1).hashCode())
  })
  test("inspect shows the same as toString", () =>
    assert.equal(l.toString(), l[inspect]()))
})

describe("Stream.cycle", () => {
  test("the empty stream cycles to itself", () => {
    const e = Stream.empty<number>()
    assert.equal(e, e.cycle())
  })
})

describe("Stream.toLinkedList", () => {
  test("converts the empty and the non-empty stream", () => {
    assert.ok(Stream.empty<number>().toLinkedList().isEmpty())
    assert.ok(LinkedList.of(1, 2).equals(Stream.of(1, 2).toLinkedList()))
  })
})

describe("LinkedList.isNotEmpty", () => {
  test("tells whether a list has elements", () => {
    assert.ok(LinkedList.isNotEmpty(LinkedList.of(1)))
    assert.ok(!LinkedList.isNotEmpty(LinkedList.empty<number>()))
  })
})

describe("minBy and maxBy", () => {
  // with `(a, b) => a - b` minBy returns the smallest element, maxBy the largest
  test("minBy", () => {
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.equal(
      1,
      Vector.of(1, 5, 3)
        .minBy((a, b) => a - b)
        .getOrThrow()
    )
    assert.equal(
      1,
      Vector.of(3, 1)
        .minBy((a, b) => a - b)
        .getOrThrow()
    )
    assert.equal(
      1,
      Vector.of(1, 3)
        .minBy((a, b) => a - b)
        .getOrThrow()
    )
  })
  // jscpd:ignore-end
  test("maxBy", () => {
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.equal(
      5,
      Vector.of(1, 5, 3)
        .maxBy((a, b) => a - b)
        .getOrThrow()
    )
    assert.equal(
      3,
      Vector.of(3, 1)
        .maxBy((a, b) => a - b)
        .getOrThrow()
    )
    assert.equal(
      3,
      Vector.of(1, 3)
        .maxBy((a, b) => a - b)
        .getOrThrow()
    )
  })
  // jscpd:ignore-end
  test("minOn and maxOn keep the extreme", () => {
    assert.equal(1, Vector.of(2, 1, 3).minOn(identity).getOrThrow())
    assert.equal(3, Vector.of(2, 3, 1).maxOn(identity).getOrThrow())
  })
})
