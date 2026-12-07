import { describe, test } from "@jest/globals"
import { inspect, LinkedList, Option, Tuple2, Vector } from "@3fv/prelude-ts"
import * as assert from "assert"

describe("Tuple2 manipulation", () => {
  test("fst works", () => assert.equal(1, Tuple2.of(1, 2).fst()))
  test("snd works", () => assert.equal(2, Tuple2.of(1, 2).snd()))
  test("equality works", () =>
    assert.ok(Tuple2.of(1, 2).equals(Tuple2.of(1, 2))))
  test("equality fails when it should", () =>
    assert.ok(!Tuple2.of(1, 2).equals(Tuple2.of(2, 2))))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given another type on equals", () =>
    assert.equal(false, Tuple2.of(1, 2).equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given null on equals", () =>
    assert.equal(false, Tuple2.of(1, 2).equals(<any>null)))
  test("map1 works", () =>
    assert.ok(Tuple2.of(2, 2).equals(Tuple2.of(1, 2).map1(x => x * 2))))
  test("map2 works", () =>
    assert.ok(Tuple2.of(1, 4).equals(Tuple2.of(1, 2).map2(x => x * 2))))
  test("bimap works", () =>
    assert.ok(
      Tuple2.of(2, 4).equals(
        Tuple2.of(1, 2).map((x, y) => Tuple2.of(x * 2, y * 2))
      )
    ))
  test("build from tuple works", () =>
    assert.ok(Tuple2.of(1, 2).equals(Tuple2.ofPair([1, 2]))))
  test("build from array works - success", () =>
    assert.ok(
      Option.of(Tuple2.of(1, 2)).equals(Tuple2.ofArray<number, number>([1, 2]))
    ))
  test("build from array works - failure", () =>
    assert.ok(Tuple2.ofArray([1, 2, 3]).isNone()))
  test("equality works when the first element is falsy", () => {
    assert.ok(Tuple2.of(0, 1).equals(Tuple2.of(0, 1)))
    assert.ok(Tuple2.of("", 1).equals(Tuple2.of("", 1)))
    assert.ok(!Tuple2.of(0, 1).equals(Tuple2.of(0, 2)))
  })
  test("transform works", () =>
    assert.equal(
      3,
      Tuple2.of(1, 2).transform(t => t.fst() + t.snd())
    ))
  test("hashCode is equal for equal tuples", () => {
    assert.equal(Tuple2.of(1, 2).hashCode(), Tuple2.of(1, 2).hashCode())
    assert.notEqual(Tuple2.of(1, 2).hashCode(), Tuple2.of(2, 1).hashCode())
  })
  test("toPair works", () => assert.deepEqual([1, 2], Tuple2.of(1, 2).toPair()))
  test("toArray works", () =>
    assert.deepEqual([1, 2], Tuple2.of(1, 2).toArray()))
  test("toVector works", () =>
    assert.ok(Vector.of(1, 2).equals(Tuple2.of(1, 2).toVector())))
  test("toLinkedList works", () =>
    assert.ok(LinkedList.of(1, 2).equals(Tuple2.of(1, 2).toLinkedList())))
})

describe("Tuple2 identity and display", () => {
  test("a tuple equals itself", () => {
    const t = Tuple2.of(1, 2)
    assert.ok(t.equals(t))
  })
  test("inspect shows the same as toString", () => {
    const t = Tuple2.of(1, 2)
    assert.equal(t.toString(), t[inspect]())
  })
})
