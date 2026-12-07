import { describe, test } from "@jest/globals"
import {
  HashSet,
  Vector,
  Stream,
  Option,
  Tuple2,
  HashMap,
  inspect,
  instanceOf,
  MutableHashSet,
  typeOf
} from "@3fv/prelude-ts"
import { MyClass, MySubclass } from "./helpers/MyClass"
import { assertFailCompile } from "./helpers/compileProbeUtils"
import * as CollectionTest from "./helpers/collectionSuite"
import * as assert from "assert"
import { identity } from "./helpers/valueUtils"

CollectionTest.runTests("HashSet", HashSet.of, HashSet.empty)

describe("hashset construction basic sanity tests", () => {
  test("should overwrite identical values", () =>
    assert.ok(
      HashSet.empty<string>()
        .add("test")
        .add("test")
        .equals(HashSet.empty<string>().add("test"))
    ))

  test("should overwrite identical with custom types", () =>
    assert.ok(
      HashSet.empty<MyClass>()
        .add(new MyClass("a", 1))
        .add(new MyClass("a", 1))
        .add(new MyClass("a", 2))
        .equals(
          HashSet.empty<MyClass>()
            .add(new MyClass("a", 1))
            .add(new MyClass("a", 2))
        )
    ))
  test("should overwrite identical also when built using hashset.of", () =>
    assert.equal(
      1,
      HashSet.of(new MyClass("a", 1)).add(new MyClass("a", 1)).length()
    ))
  test("should support addAll on a non-empty set", () =>
    assert.ok(HashSet.of(1, 2, 3, 4).equals(HashSet.of(1, 2).addAll([3, 4]))))
  test("should support addAll on an empty set", () =>
    assert.ok(
      HashSet.of(1, 2, 3, 4).equals(
        HashSet.empty<number>().addAll([1, 2, 3, 4])
      )
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should fail at runtime on key without equality", () =>
    assert.throws(() =>
      HashSet.empty<any>().add({ field1: "test", field2: -1 })
    ))
})

describe("hashset conversions", () => {
  test("should convert to array correctly", () => {
    assert.deepEqual(
      [1, 2, 3, 4],
      HashSet.empty<number>().add(1).add(2).add(3).add(4).toArray().sort()
    )
  })
  test("empty should convert to array correctly", () => {
    assert.deepEqual([], HashSet.empty<number>().toArray())
  })
  test("should be created correctly from an array", () => {
    assert.deepEqual(
      ["a", "b", "c"],
      HashSet.ofIterable(["a", "b", "c"]).toArray().sort()
    )
  })
  test("should be created correctly from a spread", () => {
    assert.deepEqual(
      ["a", "b", "c"],
      HashSet.of("a", "b", "c").toArray().sort()
    )
  })
  test("should be displayed in a nice format by toString", () =>
    assert.equal(
      "HashSet('a', 'b', 'c')",
      HashSet.of("a", "b", "c").toString()
    ))
  test("should be displayed in a nice format by toString even when nulls", () =>
    assert.equal("HashSet(null)", HashSet.of(null).toString()))
  test("converts to string using mkString", () =>
    assert.equal("a|c|null", HashSet.of("a", null, "c").mkString("|")))
  const testSet = HashSet.of(
    new MyClass("aa", 1),
    new MyClass("aa", 2),
    new MyClass("ba", 1)
  )
  test("converts to array with multiple field sorting descending on field1", () => {
    assert.deepEqual(
      [new MyClass("ba", 1), new MyClass("aa", 1), new MyClass("aa", 2)],
      testSet.toArray({
        sortOn: [x => x.getField2(), { desc: x => x.getField1() }]
      })
    )
  })
  test("converts to array with multiple field sorting descending on field1", () => {
    assert.deepEqual(
      [new MyClass("aa", 1), new MyClass("ba", 1), new MyClass("aa", 2)],
      testSet.toArray({ sortOn: [x => x.getField2(), x => x.getField1()] })
    )
  })
  test("converts to array with multiple field sorting descending on field2", () => {
    assert.deepEqual(
      [new MyClass("aa", 2), new MyClass("aa", 1), new MyClass("ba", 1)],
      testSet.toArray({
        sortOn: [{ desc: x => x.getField2() }, x => x.getField1()]
      })
    )
  })
  test("converts to array with multiple field sorting both descending", () => {
    assert.deepEqual(
      [new MyClass("aa", 2), new MyClass("ba", 1), new MyClass("aa", 1)],
      testSet.toArray({
        sortOn: [{ desc: x => x.getField2() }, { desc: x => x.getField1() }]
      })
    )
  })
})

describe("hashset access", () => {
  test("should return true from contains", () => {
    assert.ok(HashSet.of(1, 2, 3).contains(2))
  })
  test("should return false from contains", () => {
    assert.ok(!HashSet.of(1, 2, 3).contains(4))
  })
  test("supports iterator", () => {
    let total = 0
    const iterator = HashSet.of(1, 6, 3)[Symbol.iterator]()
    let curItem = iterator.next()
    while (!curItem.done) {
      total += curItem.value
      curItem = iterator.next()
    }
    assert.equal(10, total)
  })
  test("supports empty iterator", () => {
    let total = 0
    const iterator = HashSet.empty<number>()[Symbol.iterator](),
      curItem = iterator.next()
    while (!curItem.done) {
      total += curItem.value
    }
    assert.equal(0, total)
  })
  test("supports allMatch, positive case", () =>
    assert.ok(HashSet.of(2, 4, 8).allMatch(x => x % 2 === 0)))
  test("supports allMatch, negative case", () =>
    assert.ok(!HashSet.of(2, 5, 8).allMatch(x => x % 2 === 0)))
  test("supports allMatch, empty HashSet", () =>
    assert.ok(HashSet.empty<number>().allMatch(x => x % 2 === 0)))
  test("supports anyMatch, positive case", () =>
    assert.ok(HashSet.of(3, 5, 8).anyMatch(x => x % 2 === 0)))
  test("supports anyMatch, negative case", () =>
    assert.ok(!HashSet.of(3, 5, 9).anyMatch(x => x % 2 === 0)))
  test("supports anyMatch, empty HashSet", () =>
    assert.ok(!HashSet.empty<number>().anyMatch(x => x % 2 === 0)))
  test("correct returns single positive case", () =>
    assert.equal(5, HashSet.of(5).single().getOrThrow()))
  test("correct returns single negative case", () =>
    assert.ok(HashSet.of(5, 6).single().isNone()))
  test("correct returns single empty seq", () =>
    assert.ok(HashSet.empty().single().isNone()))
  test("correctly partitions also after prepend", () =>
    assert.deepEqual(
      [
        [1, 3, 5, 7],
        [2, 4, 6, 8]
      ],
      HashSet.of(2, 3, 4, 5, 6, 7, 8)
        .add(1)
        .partition(x => x % 2 !== 0)
        .map(v => v.toVector().sortOn(identity).toArray())
    ))
  test("correctly infers the more precise left type on partition in case of typeguard", () => {
    // just checking that this compiles. 'charAt' is available on strings not numbers.
    // the intersect is to make sure that partition returns me a HashSet
    // not a Collection or something less precise than HashSet.
    HashSet.of<string | number>(1, "test", 2, "a")
      .partition(typeOf("string"))[0]
      .intersect(HashSet.of<string>("a"))
      .single()
      .getOrThrow()
      .charAt(0)
  })
  test("supports forEach, non empty set", () => {
    const list: number[] = []
    HashSet.of(1, 2, 3, 2).forEach(x => list.push(x))
    assert.deepEqual([1, 2, 3], list.sort())
  })
  test("supports forEach, empty set", () => {
    let i = 0
    HashSet.empty<number>().forEach(_x => (i += 1))
    assert.equal(0, i)
  })
})

describe("hashset equality", () => {
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given another type on equals", () =>
    assert.equal(false, HashSet.of(1).equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given null on equals", () =>
    assert.equal(false, HashSet.of(1).equals(<any>null)))
  test("should refuse elements which don't offer true equality", () =>
    assert.throws(() => HashSet.of(Vector.of([1]))))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse elements which don't offer true equality (neither equals nor hashcode)", () =>
    assert.throws(() => HashSet.of(<any>{ name: "" })))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse elements which don't offer true equality (no hashcode)", () =>
    assert.throws(() =>
      HashSet.of(<any>{ name: "", equals: (_x: any, _y: any) => true })
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse elements which don't offer true equality (no equals)", () =>
    assert.throws(() => HashSet.of(<any>{ name: "", hashCode: () => 1 })))
  test("should refuse elements which don't offer true equality (vector)", () =>
    assert.throws(() => HashSet.empty().add(Vector.of(Vector.of([1])))))
  test("should refuse elements which don't offer true equality (stream)", () =>
    assert.throws(() => HashSet.of(Stream.of([1]))))
  test("should refuse elements which don't offer true equality (option)", () =>
    assert.throws(
      // any-boundary: an Option of an array is rejected at the type level, the test checks the runtime refusal
      () => HashSet.of(Option.of([1]) as any)
    ))
  test("should refuse elements which don't offer true equality (tuple2)", () =>
    assert.throws(() => HashSet.of(Tuple2.of(1, Vector.of([1])))))
  test("should refuse elements which don't offer true equality (hashmap)", () =>
    assert.throws(() => HashSet.of(HashMap.of(["a", [1]]))))
  test("should fail compilation on an obviously bad key type", () =>
    assertFailCompile(
      "HashSet.of([1])",
      "Argument of type 'number[]' is not assignable to parameter"
    ))
})

describe("hashset combinations", () => {
  test("calculates the diff well", () =>
    assert.ok(
      HashSet.of(1, 2, 4).equals(
        HashSet.of(0, 1, 2, 3, 4).diff(HashSet.of(0, 3))
      )
    ))
  test("calculates the diff from empty well", () =>
    assert.ok(
      HashSet.empty<number>().equals(
        HashSet.empty<number>().diff(HashSet.of(0, 3))
      )
    ))
  test("calculates the intersect well", () =>
    assert.ok(
      HashSet.of(0, 3).equals(
        HashSet.of(0, 1, 2, 3, 4).intersect(HashSet.of(0, 3))
      )
    ))
  test("calculates the intersect from empty well", () =>
    assert.ok(
      HashSet.empty<number>().equals(
        HashSet.empty<number>().intersect(HashSet.of(0, 3))
      )
    ))
  test("calculates removeAll well", () =>
    assert.ok(
      HashSet.of(1, 2, 4).equals(HashSet.of(0, 1, 2, 3, 4).removeAll([0, 3]))
    ))
  test("calculates removeAll from empty well", () =>
    assert.ok(
      HashSet.empty<number>().equals(HashSet.empty<number>().removeAll([0, 3]))
    ))
  test("calculates remove well", () =>
    assert.ok(
      HashSet.of(0, 1, 2, 4).equals(HashSet.of(0, 1, 2, 3, 4).remove(3))
    ))
  test("calculates remove well event if item not present", () =>
    assert.ok(
      HashSet.of(0, 1, 2, 3, 4).equals(HashSet.of(0, 1, 2, 3, 4).remove(5))
    ))
  test("calculates remove from empty well", () =>
    assert.ok(
      HashSet.empty<number>().equals(HashSet.empty<number>().remove(3))
    ))
  test("filters correctly", () =>
    assert.ok(
      // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
      HashSet.of(2, 4).equals(
        HashSet.of(1, 2, 3, 4, 5).filter(x => x % 2 === 0)
      )
    ))
  test("filter upcasts if possible", () => {
    // here we only want to check that the code does compile,
    // that 'x' is correctly seen has MySubclass in the 3rd line
    HashSet.of<MyClass>(new MySubclass("a", 1, "b"))
      .filter(instanceOf(MySubclass))
      .filter(x => x.getField3().length > 1)
    // jscpd:ignore-end
  })
  test("keeps the custom equal/hash on filter", () =>
    assert.equal(
      1,
      HashSet.of(new MyClass("a", 1))
        .filter(_x => true)
        .add(new MyClass("a", 1))
        .length()
    ))
  test("confirms subset when correct", () =>
    assert.ok(HashSet.of(1, 2, 3).isSubsetOf(HashSet.of(0, 1, 2, 3, 4))))
  test("rejects subset when it should", () =>
    assert.ok(!HashSet.of(1, 2, 3, 5).isSubsetOf(HashSet.of(0, 1, 2, 3, 4))))
})

describe("hashset transformations", () => {
  test("map works", () =>
    assert.ok(HashSet.of(5, 6, 7).equals(HashSet.of(1, 2, 3).map(x => x + 4))))
  test("flatMap works", () =>
    assert.ok(
      HashSet.of(5, 6, 7, -5, -6, -7).equals(
        HashSet.of(1, 2, 3).flatMap(x => HashSet.of(x + 4, -x - 4))
      )
    ))
  test("mapOption works", () =>
    assert.ok(
      HashSet.of(3, 5, 7).equals(
        HashSet.of(1, 2, 3, 4, 5, 6).mapOption(x =>
          x % 2 === 0 ? Option.of(x + 1) : Option.none<number>()
        )
      )
    ))
  test("should fold correctly", () =>
    assert.equal(
      6,
      HashSet.of(1, 2, 3).fold(0, (a, b) => a + b)
    ))
  test("should foldLeft correctly", () =>
    assert.equal(
      6,
      HashSet.of("a", "bb", "ccc").foldLeft(
        0,
        (soFar, item) => soFar + item.length
      )
    ))
  test("should foldRight correctly", () =>
    assert.equal(
      6,
      HashSet.of("a", "bb", "ccc").foldRight(
        0,
        (item, soFar) => soFar + item.length
      )
    ))
})

/** Keys that all hash to the same value, whatever their content. */
class CollidingKey {
  /** Creates the key with the identity `id`. */
  constructor(
    /** The identity of the key. */
    readonly id: number
  ) {}
  /** True when `other` has the same identity. */
  equals(other: CollidingKey): boolean {
    return !!other && other.id === this.id
  }
  /** The constant hash code. */
  hashCode(): number {
    return 7
  }
}

describe("hashset methods beyond the basics", () => {
  const set = HashSet.of(1, 2, 3)

  test("toLinkedList", () => {
    assert.deepEqual([1, 2, 3], set.toLinkedList().toArray().sort())
  })
  test("transform converts the set", () =>
    assert.equal(
      3,
      set.transform(s => s.length())
    ))
  test("inspect shows the same as toString", () =>
    assert.equal(set.toString(), set[inspect]()))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("equals compares by content", () => {
    assert.ok(set.equals(set))
    assert.ok(set.equals(HashSet.of(3, 2, 1)))
    assert.ok(!set.equals(HashSet.of(1, 2)))
    assert.ok(!set.equals(HashSet.of(1, 2, 4)))
    assert.ok(!set.equals(<any>null))
    assert.ok(!set.equals(<any>{}))
  })
  test("an emptied set equals the empty set", () => {
    const emptied = HashSet.of(1).remove(1)
    assert.ok(emptied.equals(HashSet.empty<number>()))
    assert.ok(!emptied.equals(set))
  })
  test("hashCode is equal for equal sets, whatever the insertion order", () => {
    assert.equal(set.hashCode(), HashSet.of(3, 1, 2).hashCode())
    const a = new CollidingKey(1),
      b = new CollidingKey(2)
    assert.equal(HashSet.of(a, b).hashCode(), HashSet.of(b, a).hashCode())
    assert.equal(
      HashMap.of<CollidingKey, number>([a, 1], [b, 2]).hashCode(),
      HashMap.of<CollidingKey, number>([b, 2], [a, 1]).hashCode()
    )
  })
})

describe("the empty hashset", () => {
  const empty = HashSet.empty<number>()

  test("queries", () => {
    assert.equal(0, empty.length())
    assert.ok(empty.isEmpty())
    assert.ok(!empty.contains(1))
    assert.ok(!empty.anyMatch(() => true))
    assert.ok(empty.allMatch(() => false))
    assert.ok(empty.findAny(() => true).isNone())
    assert.equal(
      7,
      empty.foldLeft(7, (a, b) => a + b)
    )
    assert.deepEqual([], Array.from(empty))
  })
  test("transformations stay empty", () => {
    assert.equal(
      empty,
      empty.map(x => x + 1)
    )
    assert.equal(
      empty,
      empty.mapOption(x => Option.of(x))
    )
    assert.equal(
      empty,
      empty.filter(x => x > 0)
    )
    assert.equal(
      empty,
      empty.forEach(() => {})
    )
    assert.equal(empty, empty.remove(1))
    assert.equal(empty, empty.diff(HashSet.of(1)))
    assert.equal(empty, empty.intersect(HashSet.of(1)))
    assert.equal(empty, empty.addAll([]))
    assert.ok(empty.groupBy(identity).isEmpty())
    const [a, b] = empty.partition(x => x > 0)
    assert.equal(empty, a)
    assert.equal(empty, b)
  })
  test("conversions", () => {
    assert.deepEqual([], empty.toArray())
    assert.ok(empty.toVector().isEmpty())
    assert.ok(empty.toLinkedList().isEmpty())
    assert.equal("HashSet()", empty.toString())
    assert.equal("", empty.mkString(","))
    assert.equal(0, empty.hashCode())
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("equals", () => {
    assert.ok(empty.equals(HashSet.empty<number>()))
    assert.ok(empty.equals(HashSet.of(1).remove(1)))
    assert.ok(!empty.equals(HashSet.of(1)))
    assert.ok(!empty.equals(<any>null))
    assert.ok(!empty.equals(<any>{}))
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("add builds a set with the right equality", () => {
    assert.ok(HashSet.of(1).equals(empty.add(1)))
    assert.ok(HashSet.of("a").equals(HashSet.empty<string>().add("a")))
    assert.ok(
      HashSet.of(new CollidingKey(1)).equals(
        HashSet.empty<CollidingKey>().add(new CollidingKey(1))
      )
    )
    assert.equal(1, HashSet.empty<any>().add(null).length())
    assert.ok(HashSet.empty<any>().add(null).contains(null))
  })
})

describe("mutable hashset", () => {
  test("builds from an array and an iterable", () => {
    assert.equal(3, MutableHashSet.of(1, 2, 3).length())
    assert.equal(2, MutableHashSet.ofIterable(new Set([1, 2])).length())
    assert.equal(0, MutableHashSet.new<number>().length())
    assert.equal(0, MutableHashSet.of<number>().length())
    assert.equal(0, MutableHashSet.ofIterable(new Set<number>()).length())
  })
  test("add mutates the set", () => {
    const s = MutableHashSet.new<number>()
    assert.equal(s, s.add(1))
    assert.ok(s.contains(1))
  })
  test("addAll mutates the set", () => {
    const s = MutableHashSet.new<number>()
    assert.equal(s, s.addAll([1, 2]))
    assert.equal(s, s.addAll(new Set([3])))
    assert.equal(3, s.length())
  })
  test("remove mutates the set", () => {
    const s = MutableHashSet.of(1, 2)
    assert.equal(s, s.remove(1))
    assert.ok(!s.contains(1))
    assert.ok(s.contains(2))
  })
  test("removeAll mutates the set", () => {
    const s = MutableHashSet.of(1, 2, 3)
    assert.equal(s, s.removeAll([1, 3]))
    assert.deepEqual([2], s.toArray())
  })
})
