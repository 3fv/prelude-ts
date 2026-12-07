import { describe, test } from "@jest/globals"
// jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
import { LinkedList } from "@3fv/prelude-ts"
import { MyClass } from "./helpers/MyClass"
import * as SeqTest from "./helpers/seqSuite"
import * as assert from "assert"

SeqTest.runTests(
  "LinkedList",
  LinkedList.ofIterable,
  // jscpd:ignore-end
  LinkedList.of,
  LinkedList.empty,
  LinkedList.unfoldRight,
  "ConsLinkedList"
)

describe("LinkedList toString", () => {
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("serializes to string correctly", () =>
    assert.equal("LinkedList(1, 2, 3)", LinkedList.of(1, 2, 3).toString()))
  test("serializes to string correctly - arrays & strings", () =>
    assert.equal("LinkedList([1,'a'])", LinkedList.of([1, "a"]).toString()))
  test("serializes to string correctly - custom toString", () =>
    assert.equal(
      "LinkedList({field1: hi, field2: 99})",
      LinkedList.of(new MyClass("hi", 99)).toString()
    ))
  test("serializes to string correctly - plain map", () =>
    assert.equal(
      'LinkedList({"name":"hi","age":99})',
      LinkedList.of({ name: "hi", age: 99 }).toString()
    ))
  test("takes advantage of isEmpty", () => {
    const list = LinkedList.of(1, 2, 3)
    if (!list.isEmpty()) {
      list.head().get()
    }
  })
})

describe("static LinkedList.zip", () => {
  test("performs static correctly", () => {
    const r = LinkedList.zip<[number, string, number]>(
      [1, 2],
      ["a", "b"],
      LinkedList.of(11, 10, 9)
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
