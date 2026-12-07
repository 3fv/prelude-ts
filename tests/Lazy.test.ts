import { describe, test } from "@jest/globals"
import { inspect, Lazy } from "@3fv/prelude-ts"
import * as assert from "assert"

describe("lazy basics", () => {
  test("should be lazy", () => {
    let evaluated = false
    const val = () => {
        evaluated = true
        return 2
      },
      l = Lazy.of(val)
    assert.equal(false, evaluated)
    assert.equal(2, l.get())
    assert.equal(true, evaluated)
    // should get the same when it's cashed
    // but shouldn't evaluate again
    evaluated = false
    assert.equal(2, l.get())
    assert.equal(false, evaluated)
  })
  test("map should be lazy", () => {
    let evaluated = false
    const val = () => {
        evaluated = true
        return 2
      },
      l = Lazy.of(val),
      l2 = l.map(x => x * 2)
    assert.equal(false, evaluated)
    assert.equal(4, l2.get())
    assert.equal(true, evaluated)
  })
  test("should convert to string properly, value not present", () =>
    assert.equal("Lazy(?)", Lazy.of(() => 5).toString()))
  test("should convert to string properly, value present", () => {
    const l = Lazy.of(() => 5)
    l.get()
    assert.equal("Lazy(5)", l.toString())
  })
})

describe("lazy inspect", () => {
  test("shows the same as toString", () => {
    const lazy = Lazy.of(() => 5)
    assert.equal(lazy.toString(), lazy[inspect]())
  })
})
