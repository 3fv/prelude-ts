import { describe, jest, test } from "@jest/globals"
import { Future, Vector, Option, Either } from "@3fv/prelude-ts"
import * as fs from "fs"
import * as assert from "assert"
import { NumberPair } from "./helpers/NumberPair"

// any-boundary: the test passes values outside the declared types to check the runtime behaviour
/** Asserts that `promise` rejects with `val`. */
// any-boundary: the test passes values outside the declared types to check the runtime behaviour
async function ensureFailedWithValue<T>(val: any, promise: Promise<T>) {
  try {
    await promise
    assert.ok(false)
  } catch (err) {
    assert.deepEqual(val, err)
  }
}

describe("Future.of", () => {
  // promise-primitive: the test builds the promise whose settlement it observes
  test("properly wraps successful promises with of", async () => {
    assert.deepEqual(5, await Future.of(new Promise((a, _r) => a(5))))
  })
  test("properly wraps failed promises with of", async () => {
    // shows the need for future.catch!?
    // await Future.of(new Promise((a,r) => r(5)))
    return ensureFailedWithValue(5, Future.of(Promise.reject(5)).toPromise())
  })
})
describe("Future.ofCallback", () => {
  test("properly operates with fs.readFile", async () => {
    const readme = await Future.ofCallback<string>(cb =>
      fs.readFile("README.md", "utf-8", cb)
    )
    // the readme should be long at least 1000 bytes
    assert.ok(readme.length > 1000)
  })
  test("properly operates with fs.readFile in case of errors", async () => {
    try {
      const _passwd = await Future.ofCallback<string>(cb =>
        fs.readFile("README.mddd", "utf-8", cb)
      )
      assert.ok(false) // should not make it here
    } catch (err) {
      // file does not exist
      assert.equal("ENOENT", err.code)
    }
  })
})
describe("Future basics", () => {
  test("works when triggered", async () => {
    let i = 0
    await Future.ofPromiseCtor(done => done(++i))
    assert.deepEqual(1, i)
  })
  test("works when failed", async () => {
    let i = 0
    try {
      await Future.ofPromiseCtor((done, err) => err(++i))
    } catch (err) {
      assert.deepEqual(1, err)
      assert.deepEqual(1, i)
    }
  })
  // promise-primitive: the test builds the promise whose settlement it observes
  test("handles errors", async () => {
    let i = 0
    let msg: Error | null = null
    Future.ofPromiseCtor(_done => {
      throw "oops"
    })
      .map(_x => ++i)
      .onFailure(err => (msg = err))
      .toPromise()
      .then(
        _success => assert.ok(false),
        failed => {
          assert.deepEqual("oops", failed)
          assert.deepEqual(0, i)
          assert.deepEqual("oops", msg)
        }
      )
  })
  test("handles a throw in map", async () => {
    // i'm not crazy about this behaviour (not really functor-law like)
    // but it's JS we're dealing with in the end :-(
    return ensureFailedWithValue(
      "oops",
      Future.ok(5)
        .map<number>(_x => {
          throw "oops"
        })
        .toPromise()
    )
  })
  test("handles a throw in flatMap", async () => {
    // i'm not crazy about this behaviour (not really functor-law like)
    // but it's JS we're dealing with in the end :-(
    return ensureFailedWithValue(
      "oops",
      Future.ok(5)
        .flatMap<number>(_x => {
          throw "oops"
        })
        .toPromise()
    )
  })
  test("called only once if triggered twice", async () => {
    let i = 0
    const f = Future.ofPromiseCtor(done => {
      ++i
      done(1)
    })
    await f
    assert.deepEqual(1, i)
    await f
    assert.deepEqual(1, i)
  })
})
describe("Future.map*", () => {
  test("map triggers and works", async () => {
    let i = 0
    const f = Future.ofPromiseCtor<number>(done => done(++i)).map(x => x * 2)
    assert.deepEqual(1, i)
    assert.deepEqual(2, await f)
  })
  // promise-primitive: the test builds the promise whose settlement it observes
  // raw-null-guard: the test checks the raw value the library returned
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("map doesn't flatten promises", async () => {
    const _i = 0,
      f = Future.ofPromiseCtor<number>(done => done(5)).map(
        x => new Promise((r, _f) => r(x + 1))
      )
    assert.ok((<any>await f).then !== null) // should get a promise out
  })
  // raw-null-guard: the test checks the raw value the library returned
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("map doesn't flatten futures", async () => {
    const _i = 0,
      f = Future.ok(5).map(x => Future.ofPromiseCtor(done => done(x + 1)))
    assert.ok((<any>await f).getPromise !== null) // should get a future out
  })
  test("mapFailure works", async () => {
    return ensureFailedWithValue(
      "SORRY",
      Future.failed("sorry")
        .mapFailure(err => err.toUpperCase())
        .toPromise()
    )
  })
  test("mapFailure is a nop on successful futures", async () => {
    assert.deepEqual(5, await Future.ok(5).mapFailure(_ => "oops"))
  })
  // raw-null-guard: the test checks the raw value the library returned
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("flatMap does flatten futures", async () => {
    const f = Future.ok(5).flatMap(x =>
      Future.ofPromiseCtor(done => done(x + 1))
    )
    assert.ok((<any>await f).getPromise === undefined) // shouldn't get a future out
    assert.deepEqual(6, await f)
  })
})
describe("Future.liftA*", () => {
  test("applies liftAp properly", async () => {
    const fn = (x: NumberPair) => ({ a: x.a + 1, b: x.b - 2 }),
      computationPromise = Future.liftAp(fn)({
        a: Future.ok(5),
        b: Future.ofPromiseCtor(done => done(12))
      })
    assert.deepEqual({ a: 6, b: 10 }, await computationPromise)
  })
  test("applies liftAp properly in case of failure", async () => {
    const fn = (x: NumberPair) => ({ a: x.a + 1, b: x.b - 2 }),
      computationPromise = Future.liftAp(fn)({
        a: Future.ok(5),
        b: Future.failed("sorry")
      })
    return ensureFailedWithValue("sorry", computationPromise.toPromise())
  })
  test("applies liftA2 properly", async () => {
    const fn = (a: number, b: number) => ({ a: a + 1, b: b - 2 }),
      computationPromise = Future.liftA2(fn)(
        Future.ok(5),
        Future.ofPromiseCtor(done => done(12))
      )
    assert.deepEqual({ a: 6, b: 10 }, await computationPromise)
  })
  test("applies liftA2 properly in case of failure", async () => {
    const fn = (a: number, b: number) => ({ a: a + 1, b: b - 2 }),
      computationPromise = Future.liftA2(fn)(
        Future.ok(5),
        Future.failed("sorry")
      )
    return ensureFailedWithValue("sorry", computationPromise.toPromise())
  })
})
describe("Future.lift", () => {
  test("lifts a simple promise", async () => {
    const fn = (x: number) => Promise.resolve(x + 1),
      fn2 = Future.lift(fn)
    assert.equal(5, await fn2(4))
  })
  test("lifts a failing promise", async () => {
    const fn = (x: number) => Promise.reject(x + 1),
      fn2 = Future.lift(fn)
    try {
      await fn2(4)
      assert.ok(false)
    } catch (ex) {
      assert.equal(5, ex)
    }
  })
})
describe("Future.traverse", () => {
  test("traverses properly", async () => {
    assert.deepEqual(
      [1, 2, 3],
      await Future.traverse([1, 2, 3], Future.ok).map(v => v.toArray())
    )
  })
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("traverses properly in case of failure", async () => {
    return ensureFailedWithValue(
      "3",
      Future.traverse(
        [1, 2, 3],
        x =>
          Future.ofPromiseCtor(() => {
            if (x >= 3) {
              throw x
            }
          })
        // jscpd:ignore-end
      )
        .map(v => v.toArray())
        .toPromise()
    )
  })
  // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
  test("handles failures properly also with maxConcurrent>1", async () => {
    return ensureFailedWithValue(
      "3",
      Future.traverse(
        [1, 2, 3],
        x =>
          Future.ofPromiseCtor(() => {
            if (x >= 3) {
              throw x
              // jscpd:ignore-end
            }
          }),
        { maxConcurrent: 3 }
      )
        .map(v => v.toArray())
        .toPromise()
    )
  })
  test("honors maxConcurrent", async () => {
    const checkMaxConcurrent = async (input: number[], maxC: number) => {
      /** One start or finish of a future. */
      interface Operation {
        /** Whether the future started or finished. */
        type: string
        /** The future's input. */
        input: number
        /** When it happened, in milliseconds. */
        time: number
      }
      const operationsOrder: Operation[] = [],
        mkFuture = (i: number): Future<number> =>
          Future.ofPromiseCtor(done => {
            operationsOrder.push({
              type: "start",
              input: i,
              time: new Date().getTime()
            })
            setTimeout(
              v => {
                operationsOrder.push({
                  type: "finish",
                  input: i,
                  time: new Date().getTime()
                })
                done(v)
              },
              Math.random() * 50,
              i * 2
            )
          }),
        r = await Future.traverse(input, mkFuture, { maxConcurrent: maxC })
      assert.ok(Vector.ofIterable(input.map(x => x * 2)).equals(r))
      const concurrent = Vector.ofIterable(operationsOrder).scanLeft(
        0,
        (soFar, cur) => soFar + (cur.type === "start" ? 1 : -1)
      )
      // we should start at 0 ops, then start/stop for each item in the list.
      assert.equal(input.length * 2 + 1, concurrent.length())
      const expectedConc = []
      // number of concurrent increases from 0
      for (let i = 0; i <= maxC; i++) {
        expectedConc.push(i)
      }
      // constantly switching between maxC & maxC-1 as
      // futures complete
      let flip = true
      for (let i = maxC; i < input.length * 2 - maxC - 1; i++) {
        expectedConc.push(flip ? maxC - 1 : maxC)
        flip = !flip
      }
      // decrease back to 0
      for (let i = maxC; i >= 0; i--) {
        expectedConc.push(i)
      }
      assert.deepEqual(expectedConc, concurrent.toArray())
    }
    checkMaxConcurrent([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 3)
    checkMaxConcurrent([1, 2, 3, 4, 5, 6, 7, 8, 9], 6)
  })
})
describe("Future.sequence", () => {
  test("sequences properly", async () => {
    assert.deepEqual(
      [1, 2, 3],
      await Future.sequence([Future.ok(1), Future.ok(2), Future.ok(3)]).map(v =>
        v.toArray()
      )
    )
  })
  test("sequences properly in case of failure", async () => {
    return ensureFailedWithValue(
      "3",
      Future.sequence([Future.ok(1), Future.ok(2), Future.failed("3")])
        .map(v => v.toArray())
        .toPromise()
    )
  })
})
// jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
describe("Future.firstCompletedOf", () => {
  // TODO in these tests check the elapsed time is short!
  test("returns the one finishing the first", async () => {
    assert.deepEqual(
      1,
      await Future.firstCompletedOf([
        Future.ofPromiseCtor(done => setTimeout(done, 100, 3)),
        Future.ok(1)
      ])
    )
  })
  // jscpd:ignore-end
  test("returns the one finishing even if it's a failure", async () => {
    return ensureFailedWithValue(
      "3",
      Future.firstCompletedOf([
        Future.ofPromiseCtor(done => setTimeout(done, 100, 1)),
        Future.failed("3")
      ]).toPromise()
    )
  })
})
// jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
describe("Future.firstSuccessfulOf", () => {
  // TODO in these tests check the elapsed time is short!
  test("returns the one finishing the first", async () => {
    assert.deepEqual(
      1,
      await Future.firstSuccessfulOf([
        Future.ofPromiseCtor(done => setTimeout(done, 100, 3)),
        Future.ok(1)
      ])
    )
  })
  // jscpd:ignore-end
  test("returns the one finishing slower if the other one is a failure", async () => {
    const v = await Future.firstSuccessfulOf([
      Future.ofPromiseCtor(done => setTimeout(done, 20, 1)),
      Future.failed("3")
    ]).toPromise()
    assert.equal(1, v)
  })
})
describe("Future.filter", () => {
  test("is a nop if no filter to do", async () => {
    assert.deepEqual(
      5,
      await Future.ok(5).filter(
        x => x >= 2,
        v => "value was " + v
      )
    )
  })
  test("is a nop if the future was failed", async () => {
    return ensureFailedWithValue(
      "already bad",
      Future.failed<number>("already bad")
        .filter(
          x => x >= 2,
          v => "value was " + v
        )
        .toPromise()
    )
  })
  test("does filter if it applies", async () => {
    return ensureFailedWithValue(
      "value was 1",
      Future.ok(1)
        .filter(
          x => x >= 2,
          v => "value was " + v
        )
        .toPromise()
    )
  })
})
describe("Future.recoverWith", () => {
  test("is a nop if the first promise succeeds, even if it's slower", async () => {
    assert.deepEqual(
      1,
      await Future.ofPromiseCtor(done => setTimeout(done, 50, 1)).recoverWith(
        _ => Future.ok(2)
      )
    )
  })
  test("falls back to the second promise in case the first one fails", async () => {
    assert.deepEqual("oops", await Future.failed("oops").recoverWith(Future.ok))
  })
  test("falls back to the second promise in case both fail", async () => {
    return ensureFailedWithValue(
      "still not",
      Future.failed("oops")
        .recoverWith(_ => Future.failed("still not"))
        .toPromise()
    )
  })
})
describe("Future.find", () => {
  test("returns the first future if it matches", async () => {
    const actual = await Future.find([Future.ok(2)], x => x >= 0)
    assert.ok(Option.of(2).equals(actual))
  })
  test("returns nothing if no future matches", async () => {
    const actual = await Future.find([Future.ok(-1)], x => x >= 0)
    assert.ok(Option.none().equals(actual))
  })
  test("returns nothing if all futures fail", async () => {
    const actual = await Future.find([Future.failed<number>(-1)], x => x >= 0)
    assert.ok(Option.none().equals(actual))
  })
  test("returns the first matching", async () => {
    const actual = await Future.find(
      [
        Future.ok(-1),
        Future.failed<number>(5),
        Future.ok(-3),
        Future.ok(6),
        Future.ok(7)
      ],
      x => x >= 0
    )
    assert.ok(Option.of(6).equals(actual))
  })
  test("doesn't wait if there's a success", async () => {
    let waited = false
    const actual = await Future.find(
      [
        Future.ok(-1),
        Future.failed<number>(5),
        Future.ok(-3),
        Future.ofPromiseCtor<number>(done =>
          setTimeout(() => {
            waited = true
            done(6)
          }, 60)
        ),
        Future.ok(7)
      ],
      x => x >= 0
    )
    assert.ok(Option.of(7).equals(actual))
    assert.ok(!waited)
  })
})
describe("Future.on*", () => {
  test("calls onSuccess when it should", async () => {
    let v = 0
    await Future.ok(5).onSuccess(x => (v = x))
    assert.deepEqual(5, v)
  })
  test("doesn't calls onSuccess when it shouldn't", async () => {
    let v = 0
    let failed = false
    try {
      await Future.failed<number>(5).onSuccess(x => (v = x))
    } catch {
      failed = true
    }
    assert.ok(failed)
    assert.deepEqual(0, v)
  })
  test("doesn't call onFailure when it shouldn't", async () => {
    let v = 0
    await Future.ok(5).onFailure(x => (v = x))
    assert.deepEqual(0, v)
  })
  test("calls onFailure when it should", async () => {
    let v = 0
    let failed = false
    try {
      await Future.failed(5).onFailure(x => (v = x))
    } catch {
      failed = true
    }
    assert.ok(failed)
    assert.deepEqual(5, v)
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("calls onComplete on success", async () => {
    let v: any = undefined
    await Future.ok(5).onComplete(x => (v = x))
    assert.ok(Either.right(5).equals(v))
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("calls onComplete on failure", async () => {
    let v: any = undefined
    try {
      await Future.failed(5).onComplete(x => (v = x))
    } catch {
      // the failed future rethrows; only the completion callback's value matters
    }
    assert.ok(Either.left(5).equals(v))
  })
})

describe("Future do notation*", () => {
  test("do notation creates a successful future", async () => {
    const f1 = Future.ok(1),
      f2 = Future.ok(2),
      f3 = Future.do(async () => {
        const v1 = await f1,
          v2 = await f2
        return v1 + v2
      }),
      v3 = await f3
    assert.deepEqual(3, v3)
  })

  test("do notation creates a failed future", async () => {
    const f1 = Future.ok(1),
      f2 = Future.failed<number>("bad number"),
      f3 = Future.do(async () => {
        const v1 = await f1,
          v2 = await f2
        return v1 + v2
      })

    try {
      const _v3 = await f3
      assert.fail("Error: Future must fail")
    } catch (error) {
      assert.deepEqual(error, "bad number")
    }
  })
})

describe("Future<void>", () => {
  test("builds a successful void future with ok", async () => {
    const f: Future<void> = Future.ok<void>(undefined)
    assert.strictEqual(undefined, await f)
  })
  // promise-primitive: the test builds the promise whose settlement it observes
  test("builds a void future from a Promise<void>", async () => {
    let ran = false
    const f: Future<void> = Future.of(
      new Promise<void>(resolve => {
        ran = true
        resolve()
      })
    )
    await f
    assert.ok(ran)
  })
  test("builds a void future with ofPromiseCtor and do", async () => {
    const f1: Future<void> = Future.ofPromiseCtor<void>(resolve =>
        setTimeout(resolve, 1)
      ),
      f2: Future<void> = Future.do(async () => {
        await f1
      })
    assert.strictEqual(undefined, await f2.toPromise())
  })
  test("maps to and from void", async () => {
    const f1: Future<void> = Future.ok(5).map((_): void => {}),
      f2: Future<number> = f1.flatMap(() => Future.ok(6))
    assert.deepEqual(6, await f2)
  })
  test("sequences void futures", async () => {
    const f = Future.sequence<void>([
      Future.ok<void>(undefined),
      Future.ok<void>(undefined)
    ])
    assert.deepEqual(2, (await f).length())
  })
  test("runs a disposer on a void future", async () => {
    let disposed = false
    await Future.ok<void>(undefined).disposer(() => {
      disposed = true
    })
    assert.ok(disposed)
  })
  test("propagates failures of void futures", async () => {
    return ensureFailedWithValue("bad", Future.failed<void>("bad").toPromise())
  })
})

describe("Future disposer modes", () => {
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("finally mode disposes after a success and keeps the value", async () => {
    const calls: Array<[any, any]> = [],
      res = await Future.ok(5).disposer((err, value) => {
        calls.push([err, value])
      })
    assert.equal(5, res)
    assert.equal(1, calls.length)
    assert.equal(null, calls[0][0])
  })
  test("finally mode disposes after a failure and keeps the failure", async () => {
    let disposed = false
    await ensureFailedWithValue(
      "bad",
      Future.failed<number>("bad")
        .disposer(() => {
          disposed = true
        })
        .toPromise()
    )
    assert.ok(disposed)
  })
  test("finally mode logs a disposer which throws", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {})
    try {
      const res = await Future.ok(5).disposer(() => {
        throw new Error("dispose failed")
      })
      assert.equal(5, res)
      assert.equal(1, spy.mock.calls.length)
    } finally {
      spy.mockRestore()
    }
  })
  // promise-primitive: the test builds the promise whose settlement it observes
  test("finally mode logs a disposer which rejects", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {})
    try {
      const res = await Future.ok(5).disposer(() =>
        Promise.reject(new Error("dispose failed"))
      )
      assert.equal(5, res)
      await new Promise(resolve => setTimeout(resolve, 10))
      assert.equal(1, spy.mock.calls.length)
    } finally {
      spy.mockRestore()
    }
  })
  test("finally mode ignores a disposer returning a value", async () => {
    assert.equal(
      5,
      await Future.ok(5).disposer(() => Promise.resolve(1), "finally")
    )
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("then-catch mode disposes with the value and keeps it", async () => {
    const calls: Array<[any, any]> = [],
      res = await Future.ok(5).disposer((err, value) => {
        calls.push([err, value])
      }, "then-catch")
    assert.equal(5, res)
    assert.deepEqual([[null, 5]], calls)
  })
  test("then-catch mode fails with the error of a disposer which rejects", async () => {
    await assert.rejects(
      Future.ok(5)
        .disposer(
          () => Promise.reject(new Error("dispose failed")),
          "then-catch"
        )
        .toPromise(),
      /dispose failed/
    )
  })
  test("then-catch mode fails with the error of a disposer which throws", async () => {
    await assert.rejects(
      Future.ok(5)
        .disposer(() => {
          throw new Error("dispose failed")
        }, "then-catch")
        .toPromise(),
      /dispose failed/
    )
  })
  // any-boundary: the test passes values outside the declared types to check the runtime behaviour
  test("then-catch mode disposes with the error and keeps the failure", async () => {
    const calls: Array<[any, any]> = []
    await ensureFailedWithValue(
      "bad",
      Future.failed<number>("bad")
        .disposer((err, value) => {
          calls.push([err, value])
        }, "then-catch")
        .toPromise()
    )
    assert.deepEqual([["bad", null]], calls)
  })
  test("then-catch mode fails with the disposer error when it rejects after a failure", async () => {
    await assert.rejects(
      Future.failed<number>("bad")
        .disposer(
          () => Promise.reject(new Error("dispose failed")),
          "then-catch"
        )
        .toPromise(),
      /dispose failed/
    )
  })
  test("then-catch mode fails with the disposer error when it throws after a failure", async () => {
    await assert.rejects(
      Future.failed<number>("bad")
        .disposer(() => {
          throw new Error("dispose failed")
        }, "then-catch")
        .toPromise(),
      /dispose failed/
    )
  })
})

describe("Future calls beyond the basics", () => {
  // promise-primitive: the test builds the promise whose settlement it observes
  test("then without a rejection handler propagates the failure", async () => {
    await ensureFailedWithValue(
      "bad",
      Promise.resolve(Future.failed<number>("bad").then(x => x + 1))
    )
  })
  test("transform converts the future", async () => {
    assert.equal(6, await Future.ok(5).transform(f => f.map(x => x + 1)))
  })
  test("traverse with maxConcurrent fails when a future fails meanwhile", async () => {
    await ensureFailedWithValue(
      "bad",
      Future.traverse(
        [0, 1],
        x => (x === 0 ? Future.ok(x) : Future.failed<number>("bad")),
        { maxConcurrent: 2 }
      ).toPromise()
    )
  })
})
