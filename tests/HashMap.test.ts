import { describe, test } from "@jest/globals"
import {
  HashMap,
  HashSet,
  Vector,
  LinkedList,
  Option,
  Stream,
  Tuple2,
  fieldsHashCode,
  inspect
} from "@3fv/prelude-ts"
import { MyClass } from "./helpers/MyClass"
import { assertFailCompile } from "./helpers/compileProbeUtils"
import * as assert from "assert"
import { identity } from "./helpers/valueUtils"

/** The keys of the mapped types under test. */
enum MyEnum {
  /** The first key. */
  a = "a",
  /** The second key. */
  b = "b",
  /** The third key. */
  c = "c"
}

describe("hashmap construction basic sanity tests", () => {
  test("should overwrite values with the same key", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(5, "test")
        .put(5, "test1")
        .equals(HashMap.empty<number, string>().put(5, "test1"))
    ))
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("should overwrite values with the same key with custom types", () =>
    assert.ok(
      HashMap.empty<MyClass, string>()
        .put(new MyClass("a", 1), "test")
        .put(new MyClass("a", 1), "test1")
        .put(new MyClass("a", 2), "test1")
        .equals(
          HashMap.empty<MyClass, string>()
            // jscpd:ignore-end
            .put(new MyClass("a", 1), "test1")
            .put(new MyClass("a", 2), "test1")
        )
    ))

  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("should overwrite values with the same key with custom types when created with of()", () =>
    assert.ok(
      HashMap.empty<MyClass, string>()
        .put(new MyClass("a", 1), "test")
        .put(new MyClass("a", 1), "test1")
        .put(new MyClass("a", 2), "test1")
        .equals(
          HashMap.of<MyClass, string>([new MyClass("a", 1), "test1"]).put(
            new MyClass("a", 2),
            "test1"
          )
        )
    ))

  // jscpd:ignore-end
  test("should overwrite values with the same key with custom types when created with ofIterable()", () =>
    assert.ok(
      HashMap.ofIterable<MyClass, string>(<[MyClass, string][]>[
        [new MyClass("a", 1), "test"],
        [new MyClass("a", 2), "test1"]
      ])
        // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
        .put(new MyClass("a", 1), "test1")
        .equals(
          HashMap.of<MyClass, string>([new MyClass("a", 1), "test1"]).put(
            new MyClass("a", 2),
            "test1"
          )
        )
    ))

  // jscpd:ignore-end
  test("should support map as a key itself", () =>
    assert.ok(
      HashMap.empty<HashMap<string, number>, number>()
        .put(HashMap.empty<string, number>().put("hello", 1), 6)
        .put(HashMap.empty<string, number>().put("hello", 1), 7)
        .put(HashMap.empty<string, number>().put("bye", 1), 7)
        .equals(
          HashMap.empty<HashMap<string, number>, number>()
            .put(HashMap.empty<string, number>().put("hello", 1), 7)
            .put(HashMap.empty<string, number>().put("bye", 1), 7)
        )
    ))

  test("should build with of", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .equals(HashMap.of([1, "a"], [2, "b"]))
    ))
  test("should build with ofIterable", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .equals(
          HashMap.ofIterable(Vector.of<[number, string]>([1, "a"], [2, "b"]))
        )
    ))
  test("should put with merge", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(5, "test")
        .putWithMerge(5, "a", (a, b) => a + b)
        .equals(HashMap.empty<number, string>().put(5, "testa"))
    ))
  test("should enforce the callback parameter order on put with merge", () =>
    assert.ok(
      HashMap.of<number, string>([1, "2"], [2, "4"])
        .putWithMerge(2, "a", (a, _b) => a)
        .equals(HashMap.of<number, string>([1, "2"], [2, "4"]))
    ))
  test("should mergeWith", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "bc")
        .put(3, "d")
        .equals(
          HashMap.empty<number, string>()
            .put(1, "a")
            .put(2, "b")
            .mergeWith(
              HashMap.empty<number, string>().put(2, "c").put(3, "d"),
              (v1, v2) => v1 + v2
            )
        )
    ))
  test("should enforce the callback parameter order on mergeWith", () =>
    assert.ok(
      HashMap.of<number, number>([1, 2], [2, 4], [3, 5]).equals(
        HashMap.of<number, number>([1, 2], [2, 4]).mergeWith(
          HashMap.of([1, 3], [2, 2], [3, 5]),
          (x, _y) => x
        )
      )
    ))
  test("should remove keys", () =>
    assert.ok(
      HashMap.of<number, string>([2, "b"]).equals(
        HashMap.of<number, string>([1, "a"], [2, "b"]).remove(1)
      )
    ))
  test("should allow to remove an inexisting key", () =>
    assert.ok(
      HashMap.of<number, string>([1, "a"], [2, "b"]).equals(
        HashMap.of<number, string>([1, "a"], [2, "b"]).remove(3)
      )
    ))
  test("should allow to remove from the empty map", () =>
    assert.ok(
      HashMap.empty<number, string>().equals(
        HashMap.of<number, string>().remove(1)
      )
    ))
  test("should build from a string object dictionary", () =>
    assert.ok(
      HashMap.of<string, number>(["a", 1], ["b", 2]).equals(
        HashMap.ofObjectDictionary<number>({ a: 1, b: 2 })
      )
    ))
  test("should build from an int object dictionary", () =>
    assert.ok(
      HashMap.of<string, string>(["1", "a"], ["2", "b"]).equals(
        HashMap.ofObjectDictionary<string>({ 1: "a", 2: "b" })
      )
    ))
  test("should strip dictionary values with undefined", () =>
    assert.ok(
      HashMap.of<string, string>(["1", "a"]).equals(
        HashMap.ofObjectDictionary<string>({ 1: "a", 2: undefined })
      )
    ))
  test("should build from an enum object dictionary", () => {
    const s: { [TKey in `${MyEnum}`]: number } = { a: 1, b: 2, c: 3 },
      got = HashMap.ofObjectDictionary<number>(s)
    assert.ok(
      HashMap.of<string, number>(["a", 1], ["b", 2], ["c", 3]).equals(got)
    )
  })
  test("should build from a partial enum object dictionary", () => {
    const s: { [TKey in `${MyEnum}`]?: number } = { a: 1 },
      got = HashMap.ofObjectDictionary<number>(s)
    assert.ok(HashMap.of<string, number>(["a", 1]).equals(got))
  })
  test("should support findAny on an empty HashMap", () => {
    assert.ok(
      HashMap.empty<number, string>()
        .findAny(_x => true)
        .isNone()
    )
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should fail at runtime on key without equality", () =>
    assert.throws(() =>
      HashMap.empty<any, string>().put({ field1: "test", field2: -1 }, "value1")
    ))
})

describe("hashmap equality", () => {
  test("empty should be equal with empty", () =>
    assert.ok(
      HashMap.empty<number, string>().equals(HashMap.empty<number, string>())
    ))
  test("non empty should be not be equal with empty", () =>
    assert.ok(
      !HashMap.empty<number, string>()
        .put(1, "t")
        .equals(HashMap.empty<number, string>())
    ))
  test("empty should be not be equal with non empty", () =>
    assert.ok(
      !HashMap.empty<number, string>().equals(
        HashMap.empty<number, string>().put(1, "t")
      )
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given another type on equals", () =>
    assert.equal(
      false,
      HashMap.empty()
        .put(1, 2)
        .equals(<any>[1, 2])
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("doesn't throw when given null on equals", () =>
    assert.equal(
      false,
      HashMap.empty()
        .put(1, 2)
        .equals(<any>null)
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given another type on equals", () =>
    assert.equal(false, HashMap.empty().equals(<any>[1, 2])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("empty doesn't throw when given null on equals", () =>
    assert.equal(false, HashMap.empty().equals(<any>null)))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse keys which don't offer true equality (neither equals nor hashcode)", () =>
    assert.throws(() => HashMap.of([<any>{ name: "" }, 1])))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse keys which don't offer true equality (no hashcode)", () =>
    assert.throws(() =>
      HashMap.of([<any>{ name: "", equals: (_x: any, _y: any) => true }, 1])
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should refuse keys which don't offer true equality (no equals)", () =>
    assert.throws(() => HashMap.of([<any>{ name: "", hashCode: () => 1 }, 1])))
  test("should refuse keys which don't offer true equality", () =>
    assert.throws(() => HashMap.of([Vector.of([1]), "value"])))
  test("should refuse keys which don't offer true equality (vector)", () =>
    assert.throws(() =>
      HashMap.empty().put(Vector.of(Vector.of([1])), "value")
    ))
  test("should refuse keys which don't offer true equality (stream)", () =>
    assert.throws(() => HashMap.of([Stream.of([1]), "value"])))
  test("should refuse keys which don't offer true equality (option)", () =>
    assert.throws(
      // any-boundary: an Option of an array is rejected at the type level, the test checks the runtime refusal
      () => HashMap.of([Option.of([1]) as any, "value"])
    ))
  test("should refuse keys which don't offer true equality (tuple2)", () =>
    assert.throws(() => HashMap.of([Tuple2.of(1, Vector.of([1])), "value"])))
  test("should refuse keys which don't offer true equality (hashmap)", () =>
    assert.throws(() => HashMap.of([HashMap.of(["a", [1]]), "value"])))
  test("should fail compilation on an obviously bad key type", () =>
    assertFailCompile("HashMap.of([[1], 'test'])", "is not assignable to"))
})

describe("hashmap - toString should be nicely formatted", () => {
  test("should format strings and numbers", () =>
    assert.equal(
      "HashMap(key1: 6, key2: 7, key3: null)",
      "" +
        HashMap.empty<string, number | null>()
          .put("key1", 6)
          .put("key2", 7)
          .put("key3", null)
    ))
  test("should format custom classes", () =>
    assert.equal(
      "HashMap(key1: {field1: test, field2: -1})",
      "" + HashMap.empty<string, MyClass>().put("key1", new MyClass("test", -1))
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("should format cust class keys as well", () =>
    assert.equal(
      'HashMap({"field1":"test","field2":-1}: \'value1\')',
      "" +
        HashMap.empty<any, string>().put(
          {
            field1: "test",
            field2: -1,
            equals(this: any, b: any) {
              return this.field1 === b.field1 && this.field2 === b.field2
            },
            hashCode(this: any) {
              return fieldsHashCode(this.field1, this.field2)
            }
          },
          "value1"
        )
    ))
})

describe("hashmap extract values", () => {
  test("should retrieve values", () =>
    assert.ok(
      HashMap.empty<string, number>().put("key1", 6).get("key1").contains(6)
    ))
  test("should not find missing values", () =>
    assert.ok(
      HashMap.empty<string, number>().put("key1", 6).get("key2").isNone()
    ))
  test("should retrieve nulls", () =>
    assert.ok(
      HashMap.empty<string, number | null>()
        .put("key1", null)
        .get("key1")
        .contains(null)
    ))
  test("should get empty keySet", () =>
    assert.ok(
      HashSet.empty<string>().equals(HashMap.empty<string, string>().keySet())
    ))
  test("should get non-empty keySet", () =>
    assert.ok(
      HashSet.of("a", "c").equals(
        HashMap.empty<string, string>().put("a", "b").put("c", "d").keySet()
      )
    ))
  test("should get empty valueIterable", () =>
    assert.ok(
      HashSet.empty<string>().equals(
        HashSet.ofIterable(HashMap.empty<string, string>().valueIterable())
      )
    ))
  test("should get non-empty valueIterable", () =>
    assert.ok(
      HashSet.of("b", "d").equals(
        HashSet.ofIterable(
          HashMap.empty<string, string>()
            .put("a", "b")
            .put("c", "d")
            .valueIterable()
        )
      )
    ))
  test("should allow iteration of valueIterable more than once", () => {
    const i = HashMap.empty<string, string>()
      .put("a", "b")
      .put("c", "d")
      .valueIterable()
    HashSet.of("b", "d").equals(HashSet.ofIterable(Array.from(i)))
    HashSet.of("b", "d").equals(HashSet.ofIterable(Array.from(i)))
  })
  test("supports iterator", () => {
    let total = 0
    const letters = [],
      iterator = HashMap.empty<string, number>()
        .put("a", 1)
        .put("b", 6)
        // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
        .put("c", 3)
        [Symbol.iterator]()
    let curItem = iterator.next()
    while (!curItem.done) {
      letters.push(curItem.value[0])
      total += curItem.value[1]
      curItem = iterator.next()
    }
    // jscpd:ignore-end
    assert.equal(10, total)
    letters.sort()
    assert.deepEqual(["a", "b", "c"], letters)
  })
  test("supports empty iterator", () => {
    let total = 0
    const letters = [],
      // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
      iterator = HashMap.empty<string, number>()[Symbol.iterator]()
    let curItem = iterator.next()
    while (!curItem.done) {
      letters.push(curItem.value[0])
      total += curItem.value[1]
      curItem = iterator.next()
    }
    assert.equal(0, total)
    // jscpd:ignore-end
    assert.deepEqual([], letters)
  })
  test("correct returns single positive case", () =>
    assert.deepEqual([5, "a"], HashMap.of([5, "a"]).single().getOrThrow()))
  test("correct returns single negative case", () =>
    assert.ok(HashMap.of([5, "a"], [6, "b"]).single().isNone()))
  test("correct returns single empty map", () =>
    assert.ok(HashMap.empty<number, string>().single().isNone()))
  test("supports forEach correctly", () => {
    const list: Array<[number, string]> = []
    HashMap.of([5, "a"], [6, "b"]).forEach(x => list.push(x))
    assert.deepEqual(
      [
        [5, "a"],
        [6, "b"]
      ],
      Vector.ofIterable(list)
        .sortOn(x => x[0])
        .toArray()
    )
  })
  test("supports forEach correctly -- empty map", () => {
    let count = 0
    HashMap.empty<number, string>().forEach(_x => {
      count += 1
    })
    assert.equal(0, count)
  })
})

describe("hashmap transformation", () => {
  test("should transform through map", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(12, "key1")
        .put(6, "key2")
        .equals(
          HashMap.empty<string, number>()
            .put("key1", 6)
            .put("key2", 3)
            .map((k, v) => [v * 2, k])
        )
    ))
  test("should transform through empty map", () =>
    assert.ok(
      HashMap.empty<number, string>().equals(
        HashMap.empty<string, number>().map((k, v) => [v * 2, k])
      )
    ))
  test("flatMap works", () =>
    assert.deepEqual(
      [
        ["a", 1],
        ["b", 2],
        ["c", 3],
        ["aa", 5],
        ["bb", 6],
        ["cc", 7]
      ],
      HashMap.of<string, number>(["a", 1], ["b", 2], ["c", 3])
        .flatMap((k, v) => HashMap.of<string, number>([k + k, v + 4], [k, v]))
        .toVector()
        .sortOn(x => x[1])
        .toArray()
    ))
  test("should transform through mapValues", () =>
    assert.ok(
      HashMap.empty<string, number>()
        .put("key1", 12)
        .put("key2", 6)
        .equals(
          HashMap.empty<string, number>()
            .put("key1", 6)
            .put("key2", 3)
            .mapValues(v => v * 2)
        )
    ))
  test("should transform through empty mapValues", () =>
    assert.ok(
      HashMap.empty<string, number>().equals(
        HashMap.empty<string, number>().mapValues(v => v * 2)
      )
    ))
  test("should transform non-empty to vector", () =>
    assert.deepEqual(
      [
        ["a", 1],
        ["b", 2]
      ],
      HashMap.empty<string, number>()
        .put("a", 1)
        .put("b", 2)
        .toVector()
        .toArray()
    ))
  test("should transform empty to vector", () =>
    assert.deepEqual([], HashMap.empty<string, number>().toVector().toArray()))
  test("should transform non-empty to array", () =>
    assert.deepEqual(
      [
        ["a", 1],
        ["b", 2]
      ],
      HashMap.empty<string, number>().put("a", 1).put("b", 2).toArray()
    ))
  test("should transform empty to array", () =>
    assert.deepEqual([], HashMap.empty<string, number>().toArray()))
  test("should transform non-empty to ObjectDictionary", () =>
    assert.deepEqual(
      { a: 1, b: 2 },
      HashMap.empty<string, number>()
        .put("a", 1)
        .put("b", 2)
        .toObjectDictionary(identity)
    ))
  test("should transform empty to ObjectDictionary", () =>
    assert.deepEqual(
      {},
      HashMap.empty<string, number>().toObjectDictionary(identity)
    ))
  test("should filter properly", () =>
    assert.deepEqual(
      [
        [1, "a"],
        [3, "c"]
      ],
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .put(3, "c")
        .put(4, "d")
        .filter((k, _v) => k % 2 !== 0)
        .toArray()
    ))
  test("should filter empty properly", () =>
    assert.deepEqual([], HashMap.empty().toArray()))
  test("keeps the custom equality even after filter", () =>
    assert.ok(
      HashMap.empty<MyClass, string>()
        .put(new MyClass("a", 1), "test")
        .put(new MyClass("a", 2), "test1")
        .equals(
          HashMap.of<MyClass, string>([new MyClass("a", 1), "test1"])
            .filter(_x => true)
            .put(new MyClass("a", 1), "test")
            .put(new MyClass("a", 2), "test1")
        )
    ))
  test("should support allMatch, positive case", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .allMatch((k, _v) => k > 0)
    ))
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("should support allMatch, negative case", () =>
    assert.ok(
      !HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .allMatch((k, _v) => k < 0)
    ))
  test("should support allMatch, empty map", () =>
    // jscpd:ignore-end
    assert.ok(HashMap.empty<number, string>().allMatch((k, _v) => k > 0)))
  test("should support anyMatch, positive case", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .put(1, "a")
        .put(-1, "b")
        .anyMatch((k, _v) => k > 0)
    ))
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("should support anyMatch, negative case", () =>
    assert.ok(
      !HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .anyMatch((k, _v) => k < 0)
    ))
  test("should support anyMatch, empty map", () =>
    // jscpd:ignore-end
    assert.ok(!HashMap.empty<number, string>().anyMatch((k, _v) => k > 0)))
  test("should support contains, positive case", () =>
    assert.ok(
      HashMap.empty<number, string>().put(1, "a").put(2, "b").contains([2, "b"])
    ))
  test("should support contains, negative case", () =>
    assert.ok(
      !HashMap.empty<number, string>()
        .put(1, "a")
        .put(2, "b")
        .contains([2, "c"])
    ))
  test("should support contains, empty map", () =>
    assert.ok(!HashMap.empty<number, string>().contains([2, "b"])))
  test("should support containsKey, positive case", () =>
    assert.ok(
      HashMap.empty<number, string>().put(1, "a").put(2, "b").containsKey(2)
    ))
  test("should support containsKey, negative case", () =>
    assert.ok(
      !HashMap.empty<number, string>().put(1, "a").put(2, "b").containsKey(3)
    ))
  test("should support containsKey, empty map", () =>
    assert.ok(!HashMap.empty<number, string>().containsKey(2)))
  test("should fold correctly", () =>
    assert.deepEqual(
      [6, "c"],
      HashMap.of<number, string>([1, "a"], [2, "b"], [3, "c"]).fold(
        [0, ""],
        ([a, b], [c, d]) => [a + c, b > d ? b : d]
      )
    ))
  test("should foldLeft correctly", () =>
    assert.equal(
      6,
      HashMap.of([1, "a"], [2, "bb"], [3, "ccc"]).foldLeft(
        0,
        (soFar, [_item, val]) => soFar + val.length
      )
    ))
  test("should foldRight correctly", () =>
    assert.equal(
      6,
      HashMap.of([1, "a"], [2, "bb"], [3, "ccc"]).foldRight(
        0,
        ([_item, value], soFar) => soFar + value.length
      )
    ))
  test("should convert to linked list correctly", () =>
    assert.ok(
      LinkedList.of(Tuple2.of("a", 5), Tuple2.of("b", 6)).equals(
        HashMap.of<string, number>(["a", 5], ["b", 6])
          .toLinkedList()
          .map(Tuple2.ofPair)
      )
    ))
  test("reduce works", () =>
    assert.deepEqual(
      [3, "c"],
      HashMap.of<number, string>([1, "a"], [2, "b"], [3, "c"])
        .reduce((kv1, kv2) => (kv1[0] > kv2[0] ? kv1 : kv2))
        .getOrThrow()
    ))
  test("reduce works on an empty collection", () =>
    assert.ok(
      HashMap.empty<number, string>()
        .reduce((kv1, kv2) => (kv1[0] > kv2[0] ? kv1 : kv2))
        .isNone()
    ))
})

describe("hashmap methods beyond the basics", () => {
  const map = HashMap.of<number, string>([1, "a"], [2, "b"])

  test("toObjectDictionary converts keys with toString by default", () =>
    assert.deepEqual({ 1: "a", 2: "b" }, map.toObjectDictionary()))
  test("transform converts the map", () =>
    assert.equal(
      2,
      map.transform(m => m.length())
    ))
  test("hashCode is equal for equal maps", () => {
    assert.equal(map.hashCode(), HashMap.of([2, "b"], [1, "a"]).hashCode())
    assert.equal(0, HashMap.empty<number, string>().hashCode())
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("equals rejects non-maps and different content", () => {
    assert.ok(!map.equals(<any>null))
    assert.ok(!map.equals(<any>{}))
    assert.ok(!map.equals(HashMap.of([1, "a"])))
    assert.ok(!map.equals(HashMap.of([1, "a"], [3, "b"])))
    assert.ok(!map.equals(HashMap.of([1, "a"], [2, "c"])))
    assert.ok(map.equals(map))
  })
  test("an emptied map equals the empty map", () => {
    const emptied = HashMap.of<number, string>([1, "a"]).remove(1)
    assert.ok(emptied.equals(HashMap.empty<number, string>()))
    assert.ok(!emptied.equals(map))
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("equals on the empty map", () => {
    const empty = HashMap.empty<number, string>()
    assert.ok(!empty.equals(<any>null))
    assert.ok(!empty.equals(<any>{}))
    assert.ok(empty.equals(HashMap.of([1, "a"]).remove(1)))
    assert.ok(!empty.equals(map))
  })
  test("the empty map's methods", () => {
    const empty = HashMap.empty<number, string>()
    assert.ok(empty.get(1).isNone())
    assert.ok(empty.hasTrueEquality())
    assert.equal(
      empty,
      empty.filter(k => k > 0)
    )
    assert.ok(empty.toLinkedList().isEmpty())
    assert.ok(empty.toVector().isEmpty())
    assert.deepEqual([], empty.toArray())
    assert.ok(empty.findAny(() => true).isNone())
    assert.ok(!empty.containsKey(1))
    assert.ok(!empty.contains([1, "a"]))
    assert.equal(empty, empty.remove(1))
    assert.equal("HashMap()", empty.toString())
    assert.deepEqual([], Array.from(empty))
  })
})

describe("hashmap display and undefined values", () => {
  test("inspect shows the same as toString", () => {
    const map = HashMap.of([1, "a"])
    assert.equal(map.toString(), map[inspect]())
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("maps holding undefined under the same key are equal", () =>
    assert.ok(
      HashMap.of<number, any>([1, undefined]).equals(
        HashMap.of<number, any>([1, undefined])
      )
    ))
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("a map holding undefined is not equal to one holding a value", () => {
    assert.ok(
      !HashMap.of<number, any>([1, undefined]).equals(
        HashMap.of<number, any>([1, 2])
      )
    )
    assert.ok(
      !HashMap.of<number, any>([1, 2]).equals(
        HashMap.of<number, any>([1, undefined])
      )
    )
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("a map holding undefined is not equal to one with another key", () =>
    assert.ok(
      !HashMap.of<number, any>([1, undefined]).equals(
        HashMap.of<number, any>([2, undefined])
      )
    ))
})
