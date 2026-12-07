import { describe, test } from "@jest/globals"
import { fc } from "@fast-check/jest"
import { LinkedList, Stream, Vector } from "@3fv/prelude-ts"
import { Seq } from "@3fv/prelude-ts/Seq"
import * as assert from "assert"

/** The number of random operation sequences a run applies. */
const TestsToRun = 2000,
  /** The number of operations in a sequence. */
  OpsToRun = 64,
  /** The upper bound of an operation's array length or count. */
  RandomArrayMaxLength = 256,
  /** An array of the given length: `[0, 1, ..., length - 1]`. */
  rangeOf = (length: number) =>
    Stream.iterate(0, i => i + 1)
      .take(length)
      .toArray(),
  /** One operation on a seq: its description and how it transforms a seq. */
  OperationArbitrary: fc.Arbitrary<[string, (x: Seq<number>) => Seq<number>]> =
    fc.oneof(
      fc
        .nat(RandomArrayMaxLength)
        .map((length): [string, (x: Seq<number>) => Seq<number>] => [
          "prepend " + length,
          s => s.prependAll(rangeOf(length))
        ]),
      fc.constant<[string, (x: Seq<number>) => Seq<number>]>([
        "reverse",
        s => s.reverse()
      ]),
      fc
        .nat(RandomArrayMaxLength)
        .map((length): [string, (x: Seq<number>) => Seq<number>] => [
          "append " + length,
          s => s.appendAll(rangeOf(length))
        ]),
      fc
        .nat(RandomArrayMaxLength)
        .map((count): [string, (x: Seq<number>) => Seq<number>] => [
          "take " + count,
          s => s.take(count)
        ]),
      fc
        .nat(RandomArrayMaxLength)
        .map((count): [string, (x: Seq<number>) => Seq<number>] => [
          "drop " + count,
          s => s.drop(count)
        ]),
      fc.constant<[string, (x: Seq<number>) => Seq<number>]>([
        "map *2",
        s => s.map(x => x * 2)
      ]),
      fc
        .nat(RandomArrayMaxLength)
        .map((val): [string, (x: Seq<number>) => Seq<number>] => [
          "filter >=" + val,
          s => s.filter(x => x >= val) as Seq<number>
        ])
    )

describe("Seq fuzzer", () => {
  // console-primitive: the test reports its failing inputs on the console, outside the library's logger
  test("should pass the fuzzer", () => {
    /** The seed of this run; logged, so a failure can be replayed with it. */
    const seed = Date.now() ^ (Math.random() * 0x7fffffff)

    console.log(`fuzzer: seed ${seed}`)
    fc.assert(
      fc.property(
        fc.array(OperationArbitrary, {
          minLength: OpsToRun,
          maxLength: OpsToRun
        }),
        operations => {
          let vec: Seq<number> = Vector.empty<number>()
          let llist: Seq<number> = LinkedList.empty<number>()
          let stream: Seq<number> = Stream.empty<number>()
          const ops: string[] = []

          for (const [opDesc, opFn] of operations) {
            ops.push(opDesc)

            const checkSeq = (
              desc: string,
              seq: Seq<number>,
              updateSeq: (val: Seq<number>) => void
            ) => {
              const previousSeqAr = seq.toArray(),
                previousSeq = seq
              try {
                updateSeq(opFn(seq))
              } catch (ex) {
                console.error(`*** ${desc}: got exception`)
                console.error(ops)
                throw ex
              }
              if (
                previousSeq.toArray().toString() !== previousSeqAr.toString()
              ) {
                console.error(`*** ${desc} BUG previous ${desc} was modified`)
                console.error(ops)
                assert.deepEqual(previousSeqAr, previousSeq.toArray())
              }
            }

            checkSeq("Vector", vec, n => {
              vec = n
            })
            checkSeq("LinkedList", llist, n => {
              llist = n
            })
            checkSeq("Stream", stream, n => {
              stream = n
            })

            if (vec.toArray().toString() !== llist.toArray().toString()) {
              console.error("*** vector/llist BUG")
              console.error(ops)
              assert.deepEqual(vec.toArray(), llist.toArray())
            }
            if (stream.toArray().toString() !== llist.toArray().toString()) {
              console.error("*** stream/llist BUG")
              console.error(ops)
              assert.deepEqual(stream.toArray(), llist.toArray())
            }
          }
        }
      ),
      { seed, numRuns: TestsToRun }
    )
  })
})
