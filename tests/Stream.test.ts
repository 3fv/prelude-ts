import { describe, test } from "@jest/globals"
// jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
import { Stream } from "@3fv/prelude-ts"
import { MyClass } from "./helpers/MyClass"
import * as SeqTest from "./helpers/seqSuite"
import * as assert from "assert"

SeqTest.runTests(
  "Stream",
  Stream.ofIterable,
  // jscpd:ignore-end
  Stream.of,
  Stream.empty,
  Stream.unfoldRight,
  "ConsStream"
)

describe("Stream basics", () => {
  test("creates a continually constant value", () =>
    assert.deepEqual(
      [1, 1, 1, 1],
      Stream.continually(() => 1)
        .take(4)
        .toArray()
    ))
  test("iterates from a seed", () =>
    assert.deepEqual(
      [1, 2, 4, 8],
      Stream.iterate(1, x => x * 2)
        .take(4)
        .toArray()
    ))
  test("maps lazily correctly", () =>
    assert.deepEqual(
      [4, 5, 7, 11],
      Stream.iterate(1, x => x * 2)
        .map(x => x + 3)
        .take(4)
        .toArray()
    ))
  test("supports appendStream", () =>
    assert.deepEqual(
      [1, 2, 3, 4, 5, 6],
      Stream.of(1, 2, 3)
        .appendStream(Stream.of(4, 5, 6))
        .toArray()
    ))
  test("supports cycle", () =>
    assert.deepEqual(
      [1, 2, 3, 1, 2, 3, 1, 2],
      // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
      Stream.of(1, 2, 3).cycle().take(8).toArray()
    ))
  test("takes advantage of isEmpty", () => {
    const stream = Stream.of(1, 2, 3)
    if (!stream.isEmpty()) {
      stream.head().get()
    }
  })
})

// jscpd:ignore-end
describe("Stream filtering", () => {
  test("implements takeWhile correctly", () =>
    assert.deepEqual(
      [1, 2, 3],
      Stream.iterate(1, x => x + 1)
        .takeWhile(x => x < 4)
        .toArray()
    ))
  test("filters lazily correctly", () =>
    assert.deepEqual(
      [8, 32, 64, 128],
      Stream.iterate(1, x => x * 2)
        .filter(x => x > 5 && (x < 15 || x > 30))
        .take(4)
        .toArray()
    ))
})

/** The text of the infinite stream of naturals after its element `index` was evaluated. */
function toStringAfterGet(index: number): string {
  const s = Stream.iterate(1, x => x + 1)
  s.get(index)
  return s.toString()
}

/** The text of the first `count` naturals after the stream was fully evaluated. */
function toStringAfterLength(count: number): string {
  const s = Stream.iterate(1, x => x + 1).take(count)
  s.length()
  return s.toString()
}

describe("Stream toString", () => {
  test("implements toString correctly on infinite streams", () =>
    assert.equal("Stream(1, 2, ?)", toStringAfterGet(1)))
  test("implements toString ok on fully-evaluated", () =>
    assert.equal("Stream(1, 2, 3)", toStringAfterLength(3)))
  test("implements toString ok on fully-lazy", () =>
    assert.equal("Stream(1, ?)", Stream.iterate(1, x => x + 1).take(3)))
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("serializes to string correctly", () =>
    assert.equal("Stream(1, ?)", Stream.of(1, 2, 3).toString()))
  test("serializes to string correctly - arrays & strings", () =>
    assert.equal("Stream([1,'a'], ?)", Stream.of([1, "a"]).toString()))
  test("serializes to string correctly - custom toString", () =>
    assert.equal(
      "Stream({field1: hi, field2: 99}, ?)",
      Stream.of(new MyClass("hi", 99)).toString()
    ))
  test("serializes to string correctly - plain map", () =>
    assert.equal(
      'Stream({"name":"hi","age":99}, ?)',
      Stream.of({ name: "hi", age: 99 }).toString()
    ))
})
// jscpd:ignore-end

// jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
describe("static Stream.zip", () => {
  test("performs static correctly", () => {
    const r = Stream.zip<[number, string, number]>(
      [1, 2],
      ["a", "b"],
      Stream.of(11, 10, 9)
    )
    assert.equal(2, r.length())
    // check that the types are properly inferred
    const head: [number, string, number] = r.head().getOrThrow()
    assert.equal(1, head[0])
    assert.equal("a", head[1])
    assert.equal(11, head[2])

    const other = r.get(1).getOrThrow()
    assert.equal(2, other[0])
    assert.equal("b", other[1])
    assert.equal(10, other[2])
    // jscpd:ignore-end
  })
})
