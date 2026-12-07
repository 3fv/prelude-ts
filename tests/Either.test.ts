import { describe, test } from "@jest/globals"
import { Either, inspect, LinkedList, Option, Vector } from "@3fv/prelude-ts"
import { Seq } from "@3fv/prelude-ts/Seq"
import { assertFailCompile } from "./helpers/compileProbeUtils"
import { NumberPair, NumberTriple } from "./helpers/NumberPair"
import * as assert from "assert"

describe("either comparison", () => {
  test("should mark equal eithers as equal", () =>
    assert.ok(Either.right(5).equals(Either.right<number, number>(5))))
  test("should mark different eithers as not equal", () =>
    assert.ok(!Either.right(5).equals(Either.right<number, number>(6))))
  test("should mark left as equals to left", () =>
    assert.ok(Either.left("x").equals(Either.left<string, string>("x"))))
  test("should mark left and right as not equal", () =>
    assert.ok(!Either.right(5).equals(Either.left<number, number>(5))))
  test("should mark left and right as not equal", () =>
    assert.ok(!Either.left(5).equals(Either.right<number, number>(5))))
  test("should return true on contains", () =>
    assert.ok(Either.right(5).contains(5)))
  test("should return false on contains on left", () =>
    assert.ok(!Either.left(5).contains(5)))
  test("should return false on contains", () =>
    assert.ok(!Either.right(6).contains(5)))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given another type on equals", () =>
    assert.equal(false, Either.right(1).equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given null on equals", () =>
    assert.equal(false, Either.right(1).equals(<any>null)))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given another type on equals", () =>
    assert.equal(false, Either.left(1).equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given null on equals", () =>
    assert.equal(false, Either.left(1).equals(<any>null)))
  test("should throw when comparing eithers without true equality", () =>
    assert.throws(() =>
      Either.right(Vector.of([1])).equals(
        Either.right<string, Vector<number[]>>(Vector.of([1]))
      )
    ))
  test("should fail compilation on an obviously bad equality test", () =>
    assertFailCompile(
      "Either.right([1]).equals(Either.right([1]))",
      "is not assignable to parameter"
    ))
  test("should fail compilation on an obviously bad contains test", () =>
    assertFailCompile(
      "Either.right([1]).contains([1])",
      "is not assignable to parameter"
    ))
})

describe("either transformation", () => {
  test("should transform with map", () => {
    assert.ok(
      Either.right(5).equals(Either.right<number, number>(4).map(x => x + 1))
    )
  })
  test("should handle null as Right", () =>
    assert.ok(
      Either.right(5)
        .map<number | null>(_x => null)
        .equals(Either.right<string, number | null>(null))
    ))
  test("should mark a null and a non-null Right as not equal", () => {
    assert.ok(
      !Either.right<string, number | null>(null).equals(
        Either.right<string, number | null>(5)
      )
    )
    assert.ok(
      !Either.right<string, number | null>(5).equals(
        Either.right<string, number | null>(null)
      )
    )
  })
  test("should transform a Right to string properly", () =>
    assert.equal("Right(5)", Either.right(5).toString()))
  test("should transform a Left to string properly", () =>
    assert.equal("Left(5)", Either.left(5).toString()))
  test("should transform with flatMap x->y", () => {
    assert.ok(
      Either.right(5).equals(
        Either.right<number, number>(4).flatMap(x =>
          Either.right<number, number>(x + 1)
        )
      )
    )
  })
  test("should transform with flatMap x->left", () => {
    assert.ok(
      Either.left<number, number>(5).equals(
        Either.right<number, number>(4).flatMap(_x =>
          Either.left<number, number>(5)
        )
      )
    )
  })
  test("should transform with flatMap left->left", () => {
    assert.ok(
      Either.left(4).equals(
        Either.left<number, number>(4).flatMap(x =>
          Either.right<number, number>(x + 1)
        )
      )
    )
  })
  test("should apply bimap on the left value", () =>
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.ok(
      Either.left<number, number>(4).equals(
        Either.left<number, number>(3).bimap(
          x => x + 1,
          x => x - 1
        )
      )
    ))
  // jscpd:ignore-end
  test("should apply bimap on the right value", () =>
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.ok(
      Either.right<number, number>(2).equals(
        Either.right<number, number>(3).bimap(
          x => x + 1,
          x => x - 1
        )
      )
    ))
  // jscpd:ignore-end
  test("should apply match to a right", () =>
    assert.equal(
      5,
      Either.right<number, number>(4).match({
        Right: x => x + 1,
        Left: _x => -1
      })
    ))
  test("should apply match to a left", () =>
    assert.equal(
      4,
      Either.left<number, number>(5).match({
        Right: _x => 1,
        Left: x => x - 1
      })
    ))
  test("should liftA2", () =>
    assert.ok(
      Either.right<string, number>(11).equals(
        Either.liftA2((x: number, y: number) => x + y, {} as string)(
          Either.right<string, number>(5),
          Either.right<string, number>(6)
        )
      )
    ))
  test("should abort liftA2 on left", () =>
    assert.ok(
      Either.left("bad").equals(
        Either.liftA2((x: number, y: number) => x + y, {} as string)(
          Either.right<string, number>(5),
          Either.left<string, number>("bad")
        )
      )
    ))
  test("should liftAp", () => {
    const fn = (x: NumberTriple) => x.a + x.b + x.c,
      lifted = Either.liftAp(fn, {} as number)
    assert.ok(
      Either.right(14).equals(
        lifted({
          a: Either.right<number, number>(5),
          b: Either.right<number, number>(6),
          c: Either.right<number, number>(3)
        })
      )
    )
  })
  test("should abort liftAp on left", () =>
    assert.ok(
      Either.left(2).equals(
        Either.liftAp<number, NumberPair, number>(x => x.a + x.b)({
          a: Either.right<number, number>(5),
          b: Either.left<number, number>(2)
        })
      )
    ))
  test("should lift 5-parameter functions", () => {
    assert.ok(
      Either.lift(
        (x: number, _y: number, _z: number, _a: number, _b: number) => x + 1
      )(1, 2, 3, 4, 5).equals(Either.right(2))
    )
    assert.throws(() =>
      Either.lift(
        (_x: number, _y: number, _z: number, _a: number, _b: number) =>
          undefined
        // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
      )(1, 2, 3, 4, 5)
    )
    assert.ok(
      Either.lift(
        (_x: number, _y: number, _z: number, _a: number, _b: number) => {
          throw "x"
        }
      )(1, 2, 3, 4, 5).isLeft()
    )
  })
  // jscpd:ignore-end
  test("left should provide transform", () =>
    assert.equal(
      6,
      Either.left<number, number>(5).transform(_x => 6)
    ))
  test("right should provide transform", () =>
    assert.equal(
      6,
      Either.right<number, number>(5).transform(_x => 6)
    ))
  test("should return the unchanged either if it was a left on filter", () =>
    assert.ok(
      Either.left("bad").equals(
        Either.left<string, number>("bad").filter(
          x => x < 0,
          _v => ""
        )
      )
    ))
  test("should return the unchanged either if it was a right and predicate passes on filter", () =>
    assert.ok(
      Either.right<string, number>(5).equals(
        Either.right<string, number>(5).filter(
          x => x > 0,
          _v => ""
        )
      )
    ))
  test("should return the unchanged successful either on recoverWith", () =>
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.ok(
      Either.right<number, number>(6).equals(
        Either.right<number, number>(6).recoverWith(v =>
          Either.right<number, number>(v + 1)
        )
      )
    ))
  test("should return the new either on a failed Either with recoverWith", () =>
    // jscpd:ignore-end
    assert.ok(
      Either.right<number, number>(7).equals(
        Either.left<number, number>(6).recoverWith(v =>
          Either.right<number, number>(v + 1)
        )
      )
    ))
  test("should return the new failed either on a failed Either with recoverWith", () =>
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    assert.ok(
      Either.left<number, number>(7).equals(
        Either.left<number, number>(6).recoverWith(v =>
          Either.left<number, number>(v + 1)
        )
      )
    ))
})
// jscpd:ignore-end

describe("Either helpers", () => {
  test("should do sequence when all are right", () =>
    assert.ok(
      Either.right(<Seq<number>>Vector.of(1, 2, 3)).equals(
        Either.sequence(
          Vector.of(
            Either.right<number, number>(1),
            Either.right<number, number>(2),
            Either.right<number, number>(3)
          )
        )
      )
    ))
  test("should fail sequence when some are left", () =>
    assert.ok(
      Either.left(2).equals(
        Either.sequence(
          Vector.of(
            Either.right<number, number>(1),
            Either.left<number, number>(2),
            Either.left<number, number>(3)
          )
        )
      )
    ))
})

describe("either retrieval", () => {
  test("should return the value on Right.getOrElse", () =>
    assert.equal(5, Either.right(5).getOrElse(6)))
  test("should return the alternative on Left.getOrElse", () =>
    assert.equal(6, Either.left<number, number>(5).getOrElse(6)))
  test("should return the value on Right.toVector", () =>
    assert.deepEqual([5], Either.right(5).toVector().toArray()))
  test("should return empty on Left.toVector", () =>
    assert.deepEqual([], Either.left<number, number>(5).toVector().toArray()))
  test("should not throw on Right.getOrThrow", () =>
    assert.equal(5, Either.right(5).getOrThrow()))
  test("should throw on Left.getOrThrow", () =>
    assert.throws(() => Either.left<number, number>(5).getOrThrow()))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should throw on Left.getOrThrow with custom msg", () =>
    assert.throws(
      () => Either.left<number, number>(5).getOrThrow("my custom msg"),
      (err: any) => err.message === "my custom msg"
    ))
  test("should offer get() if i checked for isRight", () => {
    const either = <Either<string, number>>Either.right(5)
    if (either.isRight()) {
      // what we are checking here is whether this does build
      // .get() is available only on Right
      assert.equal(5, either.get())
    }
  })
  test("should offer get() if i checked against isLeft", () => {
    const either = <Either<string, number>>Either.right(5)
    if (!either.isLeft()) {
      // what we are checking here is whether this does build
      // .get() is available only on Right
      assert.equal(5, either.get())
    }
  })
  test("should offer getLeft() if i checked for isLeft", () => {
    const either = <Either<string, number>>Either.left("5")
    if (either.isLeft()) {
      // what we are checking here is whether this does build
      // .get() is available only on Left
      assert.equal("5", either.getLeft())
    }
  })
  test("should offer getLeft() if i checked against isRight", () => {
    const either = <Either<string, number>>Either.left("5")
    if (!either.isRight()) {
      // what we are checking here is whether this does build
      // .get() is available only on Left
      assert.equal("5", either.getLeft())
    }
  })
})

describe("either methods beyond the basics", () => {
  const left = Either.left<string, number>("err"),
    right = Either.right<string, number>(5)

  test("mapLeft maps a left only", () => {
    assert.ok(
      Either.left<number, number>(3).equals(left.mapLeft(x => x.length))
    )
    assert.ok(right.mapLeft(x => x.length).equals(Either.right(5)))
  })
  test("orElse keeps a right and replaces a left", () => {
    const other = Either.right<string, number>(9)
    assert.ok(left.orElse(other).equals(other))
    assert.ok(right.orElse(other).equals(right))
  })
  test("ifRight runs on a right only", () => {
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    const seen: number[] = []
    assert.equal(
      right,
      right.ifRight(x => seen.push(x))
    )
    assert.equal(
      left,
      left.ifRight(x => seen.push(x))
    )
    assert.deepEqual([5], seen)
    // jscpd:ignore-end
  })
  test("ifLeft runs on a left only", () => {
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    const seen: string[] = []
    assert.equal(
      left,
      left.ifLeft(x => seen.push(x))
    )
    assert.equal(
      right,
      right.ifLeft(x => seen.push(x))
    )
    assert.deepEqual(["err"], seen)
    // jscpd:ignore-end
  })
  test("getOrCall", () => {
    assert.equal(
      5,
      right.getOrCall(() => 7)
    )
    assert.equal(
      7,
      left.getOrCall(() => 7)
    )
  })
  test("getOrThrow with an empty message uses the default", () =>
    assert.throws(() => left.getOrThrow(""), /Left.getOrThrow called!/))
  test("getOrThrow with an Error throws that error", () => {
    const err = new Error("mine")
    assert.throws(
      () => left.getOrThrow(err),
      e => e === err
    )
    assert.throws(() => left.getOrThrow(), /Left.getOrThrow called!/)
  })
  test("getLeftOrThrow", () => {
    assert.equal("err", left.getLeftOrThrow())
    assert.throws(
      () => right.getLeftOrThrow("nope"),
      e => e === "nope"
    )
    assert.throws(
      () => right.getLeftOrThrow(),
      e => e === "Left.getOrThrow called!"
    )
  })
  test("getLeftOrElse", () => {
    assert.equal("err", left.getLeftOrElse("other"))
    assert.equal("other", right.getLeftOrElse("other"))
  })
  test("getLeftOrCall", () => {
    assert.equal(
      "err",
      left.getLeftOrCall(() => "other")
    )
    assert.equal(
      "other",
      right.getLeftOrCall(() => "other")
    )
  })
  test("toOption", () => {
    assert.ok(left.toOption().isNone())
    assert.ok(Option.of(5).equals(right.toOption()))
  })
  test("toLinkedList", () => {
    assert.ok(left.toLinkedList().isEmpty())
    assert.ok(LinkedList.of(5).equals(right.toLinkedList()))
  })
  test("hashCode is stable per value", () => {
    assert.equal(left.hashCode(), Either.left("err").hashCode())
    assert.equal(right.hashCode(), Either.right(5).hashCode())
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("equals rejects non-eithers and the other side", () => {
    assert.ok(!left.equals(<any>null))
    assert.ok(!left.equals(<any>{}))
    assert.ok(!left.equals(<any>right))
    assert.ok(!right.equals(<any>null))
    assert.ok(!right.equals(<any>{}))
    assert.ok(!right.equals(<any>left))
    assert.ok(left.equals(left))
    assert.ok(right.equals(right))
  })
  test("inspect shows the same as toString", () => {
    assert.equal("Left(err)", left[inspect]())
    assert.equal("Right(5)", right[inspect]())
  })
})
