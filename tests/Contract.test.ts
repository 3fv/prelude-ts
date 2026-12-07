import { describe, expect, test } from "@jest/globals"
import {
  contractTrueEquality,
  Option,
  setContractViolationAction
} from "@3fv/prelude-ts"

describe("contract violation action", () => {
  test("throws the message by default", () => {
    expect(() => contractTrueEquality("ctx", Option.of([1]))).toThrow()
  })

  test("setContractViolationAction replaces the action", () => {
    const messages: string[] = []
    setContractViolationAction((msg: string): never => {
      messages.push(msg)
      throw new Error("custom")
    })
    try {
      expect(() => contractTrueEquality("ctx", Option.of([1]))).toThrow(
        "custom"
      )
      expect(messages).toHaveLength(1)
    } finally {
      setContractViolationAction((msg: string): never => {
        throw msg
      })
    }
  })
})
