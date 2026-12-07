import { describe, test } from "@jest/globals"
import {
  asOption,
  Either,
  inspect,
  Option,
  Some,
  None,
  Vector,
  instanceOf
} from "@3fv/prelude-ts"
import { Seq } from "@3fv/prelude-ts/Seq"
import { NumberPair, NumberTriple } from "./helpers/NumberPair"
import { MyClass, MySubclass } from "./helpers/MyClass"
import { assertFailCompile } from "./helpers/compileProbeUtils"
import * as assert from "assert"

describe("option creation", () => {
  test("should create a Some for Option.ofNullable(0)", () => {
    assert.ok(Option.ofNullable(0).equals(Option.of(0)))
    assert.ok(Option.ofNullable(0).isSome())
  })
})
describe("option comparison", () => {
  test("should mark equal options as equal", () =>
    assert.ok(Option.of(5).equals(Option.of(5))))
  test("should mark different options as not equal", () =>
    assert.ok(!Option.of(5).equals(Option.of(6))))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should mark a null and a non-null option as not equal", () =>
    assert.ok(
      !Option.of<any>(Vector.of(12, 2674)).equals(Option.of<any>(null))
    ))
  test("should mark none as equals to none", () =>
    assert.ok(Option.none<string>().equals(Option.none<string>())))
  test("should mark none and some as not equal", () =>
    assert.ok(!Option.of(5).equals(Option.none<number>())))
  test("should mark none and some as not equal", () =>
    assert.ok(!Option.none<number>().equals(Option.of(5))))
  test("should return true on contains", () =>
    assert.ok(Option.of(5).contains(5)))
  test("should return false on contains on none", () =>
    assert.ok(!Option.none().contains(5)))
  test("should return false on contains", () =>
    assert.ok(!Option.of(6).contains(5)))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given another type on equals", () =>
    assert.equal(false, Option.of(1).equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given null on equals", () =>
    assert.equal(false, Option.of(1).equals(<any>null)))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given another type on equals", () =>
    assert.equal(false, Option.none().equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given null on equals", () =>
    assert.equal(false, Option.none().equals(<any>null)))
  test("should throw when comparing options without true equality", () =>
    assert.throws(() =>
      Option.of(Vector.of([1])).equals(Option.of(Vector.of([1])))
    ))
  test("should fail compilation on an obviously bad equality test", () =>
    assertFailCompile(
      "Option.of([1]).equals(Option.of([1]))",
      "Argument of type '" + "Option<number[]>' is not assignable to parameter"
    ))
  test("should fail compilation on an obviously bad contains test", () =>
    assertFailCompile(
      "Option.of([1]).contains([1])",
      "Argument of type 'number[]' is not assignable to parameter"
    ))
})

describe("option transformation", () => {
  test("should transform with map", () => {
    assert.ok(Option.of(5).equals(Option.of(4).map(x => x + 1)))
  })
  test("should return the original Some with orCall", () => {
    assert.ok(Option.of(5).equals(Option.of(5).orCall(() => Option.none())))
  })
  test("should call the function when calling orCall on None", () => {
    assert.ok(
      Option.of(5).equals(Option.none<number>().orCall(() => Option.of(5)))
    )
  })
  test("should handle null as Some", () =>
    assert.ok(
      Option.of(5)
        .map<number | null>(_x => null)
        .equals(Option.of<number | null>(null))
    ))
  test("should transform a Some to string properly", () =>
    assert.equal("Some(5)", Option.of(5).toString()))
  test("should transform a None to string properly", () =>
    assert.equal("None()", Option.none().toString()))
  test("should transform with flatMap x->y", () => {
    assert.ok(Option.of(5).equals(Option.of(4).flatMap(x => Option.of(x + 1))))
  })
  test("should transform with flatMap x->none", () => {
    assert.ok(
      Option.none<number>().equals(
        Option.of(4).flatMap(_x => Option.none<number>())
      )
    )
  })
  test("should transform with flatMap none->none", () => {
    assert.ok(
      Option.none<number>().equals(
        Option.none<number>().flatMap(x => Option.of(x + 1))
      )
    )
  })
  test("should filter some->some", () =>
    assert.ok(Option.of(5).equals(Option.of(5).filter(x => x > 2))))
  test("should filter some->none", () =>
    assert.ok(
      Option.of(5)
        .filter(x => x < 2)
        .isNone()
    ))
  test("should filter none->none", () =>
    assert.ok(
      Option.none<number>()
        .filter(x => x < 2)
        // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
        .isNone()
    ))
  test("filter upcasts if possible", () => {
    // here we only want to check that the code does compile,
    // that 'x' is correctly seen has MySubclass in the 3rd line
    Option.of<MyClass>(new MySubclass("a", 1, "b"))
      .filter(instanceOf(MySubclass))
      .filter(x => x.getField3().length > 1)
    // jscpd:ignore-end
  })
  test("should apply match to a some", () =>
    assert.equal(
      5,
      Option.of(4).match({
        Some: x => x + 1,
        None: () => -1
      })
    ))
  test("should apply match to a nome", () =>
    assert.equal(
      -1,
      Option.none<number>().match({
        Some: x => x + 1,
        None: () => -1
      })
    ))
  test("some supports transform", () =>
    assert.equal(
      6,
      Option.of(3).transform(_x => 6)
    ))
  test("none supports transform", () =>
    assert.equal(
      6,
      Option.none<number>().transform(_x => 6)
    ))
  test("should support lists combining some & none", () => {
    const a = <Some<number>>Option.of(5),
      b = <None<number>>Option.none<number>(),
      _c = Vector.of<Option<number>>(a, b)
  })
})

describe("Option helpers", () => {
  test("should do sequence when all are some", () =>
    assert.ok(
      Option.of(<Seq<number>>Vector.of(1, 2, 3)).equals(
        Option.sequence(Vector.of(Option.of(1), Option.of(2), Option.of(3)))
      )
    ))
  test("should fail sequence when some are none", () =>
    assert.ok(
      Option.sequence(
        Vector.of(Option.of(1), Option.none<number>(), Option.of(3))
      ).isNone()
    ))
  test("should liftA2", () =>
    assert.ok(
      Option.of(11).equals(
        Option.liftA2((x: number, y: number) => x + y)(
          Option.of(5),
          Option.of(6)
        )
      )
    ))
  test("should abort liftA2 on none", () =>
    assert.ok(
      Option.none<number>().equals(
        Option.liftA2((x: number, y: number) => x + y)(
          Option.of(5),
          Option.none<number>()
        )
      )
    ))
  test("should liftAp", () =>
    assert.ok(
      Option.of(14).equals(
        Option.liftAp((x: NumberTriple) => x.a + x.b + x.c)({
          a: Option.of(5),
          b: Option.of(6),
          c: Option.of(3)
        })
      )
    ))
  test("should abort liftAp on none", () =>
    assert.ok(
      Option.none<number>().equals(
        Option.liftAp((x: NumberPair) => x.a + x.b)({
          a: Option.of(5),
          b: Option.none<number>()
        })
      )
    ))
  test("should support ifSome on Some", () => {
    let x = 0
    Option.of(5).ifSome(v => (x = v))
    assert.equal(5, x)
  })
  test("should support ifSome on None", () => {
    let x = 0
    Option.of(5)
      .filter(x => x < 0)
      .ifSome(v => (x = v))
    assert.equal(0, x)
  })
  test("should support ifNone on Some", () => {
    let x = 0
    Option.of(5).ifNone(() => (x = 5))
    assert.equal(0, x)
  })
  test("should support ifNone on None", () => {
    let x = 0
    Option.of(5)
      .filter(x => x < 0)
      .ifNone(() => (x = 5))
    assert.equal(5, x)
  })
})

describe("option retrieval", () => {
  test("should return the value on Some.getOrElse", () =>
    assert.equal(5, Option.of(5).getOrElse(6)))
  test("should return the alternative on None.getOrElse", () =>
    assert.equal(6, Option.none().getOrElse(6)))
  test("should return the value on Some.toVector", () =>
    assert.deepEqual([5], Option.of(5).toVector().toArray()))
  test("should return empty on None.toVector", () =>
    assert.deepEqual([], Option.none().toVector().toArray()))
  test("should not throw on Some.getOrThrow", () =>
    assert.equal(5, Option.of(5).getOrThrow()))
  test("should throw on None.getOrThrow", () =>
    assert.throws(() => Option.none().getOrThrow()))
  test("should throw on None.getOrThrow with custom msg", () =>
    assert.throws(
      () => Option.none().getOrThrow("my custom msg"),
      (err: Error) => err.message === "my custom msg"
    ))
  test("should offer get() if i checked for isSome", () => {
    const opt = <Option<number>>Option.of(5)
    if (opt.isSome()) {
      // what we are checking here is whether this does build
      // .get() is available only on Some not on None
      assert.equal(5, opt.get())
    }
  })
  test("should offer get() if i eliminated isNone", () => {
    const opt = <Option<number>>Option.of(5)
    if (!opt.isNone()) {
      // what we are checking here is whether this does build
      // .get() is available only on Some not on None
      assert.equal(5, opt.get())
    }
  })
  test("should allow some & none in a list", () => {
    const a = Option.of(5),
      b = Option.none<number>()
    if (a.isSome() && b.isNone()) {
      Vector.of(a.asOption(), b)
    }
  })
})

describe("lifting", () => {
  test("should lift 0-parameter functions", () => {
    assert.ok(Option.lift(() => 1)().equals(Option.of(1)))
    assert.ok(Option.lift(() => undefined)().isNone())
    assert.ok(
      Option.lift(() => {
        throw "x"
      })().isNone()
    )
  })
  test("should lift 1-parameter functions", () => {
    assert.ok(Option.lift((x: number) => x + 1)(1).equals(Option.of(2)))
    assert.ok(Option.lift((_x: number) => undefined)(1).isNone())
    assert.ok(
      Option.lift((_x: number) => {
        throw "x"
      })(1).isNone()
    )
  })
  test("should lift 2-parameter functions", () => {
    assert.ok(
      Option.lift((x: number, _y: number) => x + 1)(1, 2).equals(Option.of(2))
    )
    assert.ok(Option.lift((_x: number, _y: number) => undefined)(1, 2).isNone())
    assert.ok(
      Option.lift((_x: number, _y: number) => {
        throw "x"
      })(1, 2).isNone()
    )
  })
  test("should lift 3-parameter functions", () => {
    assert.ok(
      Option.lift((x: number, _y: number, _z: number) => x + 1)(1, 2, 3).equals(
        Option.of(2)
      )
    )
    assert.ok(
      Option.lift((_x: number, _y: number, _z: number) => undefined)(
        1,
        2,
        3
      ).isNone()
    )
    assert.ok(
      Option.lift((_x: number, _y: number, _z: number) => {
        throw "x"
      })(1, 2, 3).isNone()
    )
  })
  test("should lift 4-parameter functions", () => {
    assert.ok(
      Option.lift((x: number, _y: number, _z: number, _a: number) => x + 1)(
        1,
        2,
        3,
        4
      ).equals(Option.of(2))
    )
    assert.ok(
      Option.lift(
        (_x: number, _y: number, _z: number, _a: number) => undefined
      )(1, 2, 3, 4).isNone()
    )
    assert.ok(
      Option.lift((_x: number, _y: number, _z: number, _a: number) => {
        throw "x"
      })(1, 2, 3, 4).isNone()
    )
  })
  test("should lift 5-parameter functions", () => {
    assert.ok(
      Option.lift(
        (x: number, _y: number, _z: number, _a: number, _b: number) => x + 1
      )(1, 2, 3, 4, 5).equals(Option.of(2))
    )
    assert.ok(
      Option.lift(
        (_x: number, _y: number, _z: number, _a: number, _b: number) =>
          undefined
        // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
      )(1, 2, 3, 4, 5).isNone()
    )
    assert.ok(
      Option.lift(
        (_x: number, _y: number, _z: number, _a: number, _b: number) => {
          throw "x"
        }
      )(1, 2, 3, 4, 5).isNone()
    )
  })
  // jscpd:ignore-end
})

describe("option methods beyond the basics", () => {
  const some = Option.of(5),
    none = Option.none<number>()

  test("orElse keeps a Some and replaces a None", () => {
    assert.equal(some, some.orElse(Option.of(9)))
    assert.ok(Option.of(9).equals(none.orElse(Option.of(9))))
    assert.ok(Option.of(9).equals(none.orElse(() => Option.of(9))))
  })
  test("orCall keeps a Some and calls for a None", () => {
    assert.equal(
      some,
      some.orCall(() => Option.of(9))
    )
    assert.ok(Option.of(9).equals(none.orCall(() => Option.of(9))))
  })
  test("toEither", () => {
    assert.ok(Either.right<string, number>(5).equals(some.toEither("l")))
    assert.ok(Either.left<string, number>("l").equals(none.toEither("l")))
  })
  test("hasTrueEquality", () => {
    assert.ok(some.hasTrueEquality())
    assert.ok(none.hasTrueEquality())
    assert.ok(!Option.of([1]).hasTrueEquality())
  })
  test("hashCode", () => {
    assert.equal(some.hashCode(), Option.of(5).hashCode())
    assert.equal(1, none.hashCode())
  })
  test("inspect shows the same as toString", () => {
    assert.equal("Some(5)", some[inspect]())
    assert.equal("None()", none[inspect]())
  })
  test("asOption returns the option itself", () => {
    assert.equal(some, some.asOption())
    assert.equal(none, none.asOption())
  })
  test("the asOption function wraps nullable values", () => {
    assert.ok(asOption(5).equals(some))
    assert.ok(asOption<number>(undefined).isNone())
    assert.ok(asOption<number>(null).isNone())
  })
  test("get", () => {
    assert.equal(5, some.get())
    assert.equal(5, some.get(7))
    assert.equal(7, none.get(7))
    assert.equal(false, Option.none<boolean>().get(false))
    assert.throws(() => none.get())
  })
  test("getOrThrow", () => {
    assert.equal(5, some.getOrThrow())
    assert.throws(() => none.getOrThrow(), /getOrThrow called on none!/)
    assert.throws(() => none.getOrThrow(""), /getOrThrow called on none!/)
    assert.throws(() => none.getOrThrow("mine"), /mine/)
    const err = new Error("mine")
    assert.throws(
      () => none.getOrThrow(err),
      e => e === err
    )
  })
  test("contains", () => {
    assert.ok(some.contains(5))
    assert.ok(!some.contains(6))
    assert.ok(!none.contains(5))
  })
  test("mapIf", () => {
    assert.ok(
      Option.of(10).equals(
        some.mapIf(
          x => x < 6,
          x => x * 2
        )
      )
    )
    assert.ok(
      some.equals(
        some.mapIf(
          x => x > 6,
          x => x * 2
        )
      )
    )
    assert.ok(
      none.equals(
        none.mapIf(
          x => x < 6,
          x => x * 2
        )
      )
    )
  })
  test("mapNullable", () => {
    assert.ok(Option.of(10).equals(some.mapNullable(x => x * 2)))
    assert.ok(some.mapNullable(() => null).isNone())
    assert.ok(none.mapNullable(x => x * 2).isNone())
  })
  test("tap", () => {
    const seen: number[] = []
    assert.equal(
      some,
      some.tap(x => seen.push(x))
    )
    assert.equal(
      none,
      none.tap(x => seen.push(x))
    )
    assert.deepEqual([5], seen)
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("tapIf", () => {
    const seen: number[] = []
    some.tapIf(true, x => seen.push(x))
    some.tapIf(false, x => seen.push(x + 100))
    some.tapIf(
      x => x === 5,
      x => seen.push(x + 10)
    )
    some.tapIf(
      x => x !== 5,
      x => seen.push(x + 200)
    )
    some.tapIf(<any>"nope", x => seen.push(x + 300))
    assert.equal(
      none,
      none.tapIf(true, x => seen.push(x + 400))
    )
    assert.deepEqual([5, 15], seen)
  })
})
