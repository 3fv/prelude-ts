import { Vector } from "./Vector.js"
import { Option } from "./Option.js"
import { Either } from "./Either.js"
import { HashMap } from "./HashMap.js"
import { isPromise } from "@3fv/guard"

/**
 * The ways a disposer can be run.
 */
export enum FutureDisposerModeKind {
  /** Runs the disposer on the value or on the failure, and fails the future when the disposer fails. */
  // external-value: the published mode strings callers pass to `disposer`
  THEN_CATCH = "then-catch",
  /** Runs the disposer once the future settled, and logs the disposer's failure. */
  // external-value: the published mode strings callers pass to `disposer`
  FINALLY = "finally"
}

/**
 * Disposer type, runs on then/catch first-come first serve
 * - OR - on finally in sync mode with a catch wrapper
 */
export type FutureDisposerMode = `${FutureDisposerModeKind}`

/**
 * Disposer for promise
 */
export type FutureDisposer<T> = (
  err?: Error,
  value?: T,
  future?: Future<T>
) => Promise<T | void> | T | void

/** Returns its argument. */
function identity<T>(x: T): T {
  return x
}

/**
 * Limits how many futures `Future.traverse` runs at the same time.
 */
export interface FutureConcurrencyLimit {
  /** The most futures which run at once. */
  maxConcurrent: number
}

/**
 * A Future is the equivalent, and ultimately wraps, a javascript Promise.
 * While Futures support the [[Future.then]] call (so that among others
 * you can use `await` on them), you should call [[Future.map]] and
 * [[Future.flatMap]].
 *
 * Futures represent an asynchronous computation. A Future will only ever
 * be computed once at most. Once it's computed, calling [[Future.map]] or
 * `await` will return instantly.
 */
export class Future<T> {
  /**
   * A Disposal tool for resource cleanup, by default, uses finally mode
   *
   * @param dispose function for cleaning up resources (could be cleaner)
   * @param mode
   * @returns
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // unknown-boundary: a thrown value may be of any type
  disposer(dispose: FutureDisposer<T>, mode: FutureDisposerMode = "finally") {
    const { promise } = this,
      logFailure = (err: unknown) => {
        // console-primitive: the disposer of a settled future has no caller to report its failure to
        console.error(`disposer failed`, err)
      },
      // runs the disposer after the future settled; its failure is logged
      onFinally = () => {
        try {
          const res = dispose(null, undefined, this)
          if (isPromise(res)) {
            // promise-primitive: the disposer may return a promise, which this synchronous handler cannot await
            res.catch(logFailure)
          }
        } catch (err) {
          logFailure(err)
        }
      },
      // the promise of a future holds its value wrapped in an array
      onValue = (value: T[]) =>
        // promise-primitive: the disposer's promise is chained so that its failure fails the future
        Promise.resolve(dispose(null, value[0], this)).then(() => value),
      onError = (err: Error) =>
        // promise-primitive: the disposer's promise is chained so that its failure fails the future
        Promise.resolve(dispose(err, null, this)).then(() =>
          Promise.reject(err)
        )

    return new Future<T>(
      mode === FutureDisposerModeKind.FINALLY
        ? promise.finally(onFinally)
        : promise.then(onValue, onError)
    )
  }

  // careful cause i can't have my type be F<F<T>>
  // while the code does F<T> as JS's then does!!!
  // for that reason I wrap the value in an array
  // to make sure JS will never turn a Promise<Promise<T>>
  // in a Promise<T>
  /**
   * Creates the instance; callers use the static factories.
   *
   * @param promise the wrapped promise
   */
  private constructor(private promise: Promise<T[]>) {}

  /**
   * Build a Future in the same way as the 'new Promise'
   * constructor.
   * You get one callback to signal success (resolve),
   * failure (reject), or you can throw to signal failure.
   *
   *     Future.ofPromiseCtor<string>((resolve,reject) => setTimeout(resolve, 10, "hello!"))
   */
  // promise-primitive: Future.ofPromiseCtor exposes the executor of the Promise constructor
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  static ofPromiseCtor<T>(
    executor: (resolve: (x: T) => void, reject: (x: any) => void) => void
  ): Future<T> {
    return new Future(new Promise(executor).then(v => [v]))
  }

  /**
   * Build a Future from an existing javascript Promise.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  static of<T>(promise: Promise<T>): Future<T> {
    return new Future(promise.then(x => [x]))
  }

  /**
   * Build a Future from a node-style callback API, for instance:
   *
   *     Future.ofCallback<string>(cb => fs.readFile('/etc/passwd', 'utf-8', cb))
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  static ofCallback<T>(
    fn: (cb: (err: any, val: T) => void) => void
  ): Future<T> {
    return Future.ofPromiseCtor((resolve, reject) =>
      fn((err, data) => {
        if (err) {
          reject(err)
          return
        }
        resolve(data)
      })
    )
  }

  /**
   * Build a successful Future with the value you provide.
   */
  static ok<T>(val: T): Future<T> {
    return new Future(Promise.resolve([val]))
  }

  /**
   * Build a failed Future with the error data you provide.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  static failed<T>(reason: any): Future<T> {
    return new Future(Promise.reject(reason))
  }

  /**
   * Creates a Future from a function returning a Promise,
   * which can be inline in the call, for instance:
   *
   *     const f1 = Future.ok(1);
   *     const f2 = Future.ok(2);
   *     return Future.do(async () => {
   *         const v1 = await f1;
   *         const v2 = await f2;
   *         return v1 + v2;
   *     });
   */
  static do<T>(fn: () => Promise<T>): Future<T> {
    return Future.of(fn())
  }

  /**
   * The `then` call is not meant to be a part of the `Future` API,
   * we need then so that `await` works directly.
   *
   * Please rather use [[Future.map]] or [[Future.flatMap]].
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  then<TResult1 = T, TResult2 = never>(
    onfulfilled: (value: T) => TResult1 | PromiseLike<TResult1>,
    onrejected?:
      ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.promise.then(
      ([x]) => onfulfilled(x),
      rejected =>
        onrejected ? onrejected(rejected) : Promise.reject<TResult2>(rejected)
    )
  }

  /**
   * Get a `Promise` from this `Future`.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  toPromise(): Promise<T> {
    return this.promise.then(([x]) => x)
  }

  /**
   * Returns a `Future` that'll complete when the first `Future` of
   * the iterable you give will complete, with the value of that first
   * future. Be careful, completing doesn't necessarily mean completing
   * successfully!
   *
   * Also see [[Future.firstSuccessfulOf]]
   */
  static firstCompletedOf<T>(elts: Iterable<Future<T>>): Future<T> {
    return Future.of(
      Promise.race(Vector.ofIterable(elts).map(f => f.toPromise()))
    )
  }

  /**
   * Returns a `Future` that'll complete when the first `Future` of
   * the iterable you give will complete successfully, with the value of that first
   * future.
   *
   * Also see [[Future.firstCompletedOf]]
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  static firstSuccessfulOf<T>(elts: Iterable<Future<T>>): Future<T> {
    // https://stackoverflow.com/a/37235274/516188
    return Future.of(
      Promise.all(
        Vector.ofIterable(elts).map(p => {
          // If a request fails, count that as a resolution so it will keep
          // waiting for other possible successes. If a request succeeds,
          // treat it as a rejection so Promise.all immediately bails out.
          return p.then(
            val => Promise.reject(val),
            err => Promise.resolve(err)
          )
        })
      ).then(
        // If '.all' resolved, we've just got an array of errors.
        errors => Promise.reject(errors),
        // If '.all' rejected, we've got the result we wanted.
        val => Promise.resolve(val)
      )
    )
  }

  /**
   * Turns a list of futures in a future containing a list of items.
   * Useful in many contexts.
   *
   * But if a single future is failed, you get back a failed Future.
   *
   * Also see [[Future.traverse]]
   */
  static sequence<T>(elts: Iterable<Future<T>>): Future<Vector<T>> {
    return Future.traverse(elts, identity)
  }

  /**
   * Takes a list, a function that can transform list elements
   * to futures, then return a Future containing a list of
   * the transformed elements.
   *
   * But if a single element results in failure, the result also
   * resolves to a failure.
   *
   * There is an optional third parameter to specify options.
   * You can specify `{maxConcurrent: number}` to request that
   * the futures are not all triggered at the same time, but
   * rather only 'number' at a time.
   *
   * Also see [[Future.sequence]]
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  static traverse<T, U>(
    elts: Iterable<T>,
    fn: (x: T) => Future<U>,
    opts?: FutureConcurrencyLimit
  ): Future<Vector<U>> {
    if (!opts) {
      return Future.of(
        Promise.all(Vector.ofIterable(elts).map(x => fn(x).toPromise())).then(
          Vector.ofIterable
        )
      )
    }
    // maxConcurrent algorithm inspired by https://stackoverflow.com/a/38778887/516188
    let index = 0
    const active: Future<U>[] = [],
      results: Record<number, U> = {},
      it = elts[Symbol.iterator]()
    let failed: Future<U> | undefined
    const addAsNeeded = (_?: U): Future<Vector<U>> => {
      if (failed) {
        return <any>failed
      }
      let cur
      while (active.length < opts.maxConcurrent && !(cur = it.next()).done) {
        const p = fn(cur.value)
        active.push(p)
        const curIdx = index++
        p.onComplete(eitherRes => {
          active.splice(active.indexOf(p), 1)
          if (eitherRes.isLeft()) {
            failed = p
            return
          }
          results[curIdx] = eitherRes.get()
        })
      }
      if (!failed && active.length === 0 && cur && cur.done) {
        return Future.ok(
          HashMap.ofObjectDictionary<U>(results)
            .toVector()
            .sortOn(kv => parseInt(kv[0]))
            .map(kv => kv[1])
        )
      }
      return Future.firstCompletedOf(active).flatMap(addAsNeeded)
    }
    return addAsNeeded()
  }

  /**
   * From the list of Futures you give, will attempt to find a successful
   * Future which value matches the predicate you give.
   * We return a Future of an [[Option]], which will [[None]] in case
   * no matching Future is found.
   */
  static find<T>(
    elts: Iterable<Future<T>>,
    p: (x: T) => boolean
  ): Future<Option<T>> {
    const origElts = Vector.ofIterable(elts)
    if (origElts.isEmpty()) {
      return Future.ok(Option.none<T>())
    }
    /** A future paired with the option holding the value it resolved to. */
    type FutOptPair = [Future<T>, Option<T>]
    // map the failures to successes with option.none
    // backup the original future object matching the new future
    const velts = origElts.map(f =>
        f
          .map<FutOptPair>(item => [f, Option.of(item)])
          .recoverWith(_ => Future.ok<FutOptPair>([f, Option.none<T>()]))
      ),
      // go for the first completed of the iterable
      // remember after our map they're all successful now
      success = Future.firstCompletedOf(velts)
    return success.flatMap(([originalFuture, option]) => {
      if (option.isSome() && p(option.get())) {
        // this successful future matches our predicate, that's it.
        return success.map(x => x[1])
      }
      // this future failed or doesn't match our predicate.
      // remove the future from the input list (we can do that
      // because we "backed up" the original future in the future
      // result), and try again only with the remaining candidates
      return Future.find(
        origElts.removeFirst(future => future === originalFuture),
        p
      )
    })
  }

  /**
   * Applicative lifting for Future. 'p' stands for 'properties'.
   *
   * Takes a function which operates on a simple JS object, and turns it
   * in a function that operates on the same JS object type except which each field
   * wrapped in a Future ('lifts' the function).
   * It's an alternative to [[Future.liftA2]] when the number of parameters
   * is not two.
   *
   * @param A the object property type specifying the parameters for your function
   * @param B the type returned by your function, returned wrapped in a future by liftAp.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  static liftAp<A, B>(
    fn: (x: A) => B
  ): (x: { [K in keyof A]: Future<A[K]> }) => Future<B> {
    return x => {
      const fieldNames: Array<keyof A> = <any>Object.keys(x),
        promisesAr = fieldNames.map(n => x[n])
      let i = 0
      return Future.of(
        Promise.all(promisesAr).then(resultAr =>
          resultAr.reduce<{ [K in keyof A]: A[K] }>(
            (sofar, cur) => {
              sofar[fieldNames[i++]] = cur
              return sofar
            },
            <any>{}
          )
        )
      ).map(fn)
    }
  }

  /**
   * Applicative lifting for Future.
   * Takes a function which operates on basic values, and turns it
   * in a function that operates on futures of these values ('lifts'
   * the function). The 2 is because it works on functions taking two
   * parameters.
   *
   * @param R1 the first future type
   * @param R2 the second future type
   * @param V the new future type as returned by the combining function.
   */
  static liftA2<R1, R2, V>(
    fn: (v1: R1, v2: R2) => V
  ): (p1: Future<R1>, p2: Future<R2>) => Future<V> {
    return (p1, p2) => p1.flatMap(a1 => p2.map(a2 => fn(a1, a2)))
  }

  /**
   * Take a function returning a Promise
   * and lift it to return a [[Future]] instead.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  static lift<T extends any[], U>(
    fn: (...args: T) => Promise<U>
  ): (...args: T) => Future<U> {
    return (...args: T) => Future.of(fn(...args))
  }

  /**
   * Transform the value contained in a successful Future. Has no effect
   * if the Future was failed. Will turn a successful Future in a failed
   * one if you throw an exception in the map callback (but please don't
   * do it.. Rather use [[Future.filter]] or another mechanism).
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  map<U>(fn: (x: T) => U): Future<U> {
    return new Future<U>(this.promise.then(([x]) => [fn(x)]))
  }

  /**
   * Transform the value contained in a successful Future. You return a
   * Future, but it is then "flattened" so we still return a Future<T>
   * (and not a Future<Future<T>>).
   * Has no effect if the Future was failed. Will turn a successful Future in a failed
   * one if you throw an exception in the map callback (but please don't
   * do it.. Rather use [[Future.filter]] or another mechanism).
   * This is the monadic bind.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  flatMap<U>(fn: (x: T) => Future<U>): Future<U> {
    return new Future<U>(this.promise.then(([x]) => fn(x).promise))
  }

  /**
   * Transform the value contained in a failed Future. Has no effect
   * if the Future was successful.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  mapFailure(fn: (x: any) => any): Future<T> {
    return new Future<T>(
      this.promise.catch(x => {
        throw fn(x)
      })
    )
  }

  /**
   * Execute the side-effecting function you give if the Future is a failure.
   *
   * The Future is unchanged by this call.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  onFailure(fn: (x: any) => void): Future<T> {
    this.promise.catch(x => fn(x))
    return this
  }

  /**
   * Execute the side-effecting function you give if the Future is a success.
   *
   * The Future is unchanged by this call.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  onSuccess(fn: (x: T) => void): Future<T> {
    // we create a new promise here, need to catch errors on it,
    // to avoid node UnhandledPromiseRejectionWarning warnings
    this.promise
      .then(x => {
        fn(x[0])
        return x
      })
      .catch(_ => {})
    return this
  }

  /**
   * Execute the side-effecting function you give when the Future is
   * completed. You get an [[Either]], a `Right` if the Future is a
   * success, a `Left` if it's a failure.
   *
   * The Future is unchanged by this call.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  onComplete(fn: (x: Either<any, T>) => void): Future<T> {
    this.promise.then(
      x => {
        fn(Either.right(x[0]))
        return x
      },
      x => fn(Either.left(x))
    )
    return this
  }

  /**
   * Has no effect on a failed Future. If the Future was successful,
   * will check whether its value matches the predicate you give as
   * first parameter. If the value matches the predicate, an equivalent
   * Future to the input one is returned.
   *
   * If the value doesn't match predicate however, the second parameter
   * function is used to compute the contents of a failed Future that'll
   * be returned.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  filter(p: (x: T) => boolean, ifFail: (x: T) => any): Future<T> {
    return this.flatMap(x => (p(x) ? Future.ok(x) : Future.failed(ifFail(x))))
  }

  /**
   * Has no effect if this Future is successful. If it's failed however,
   * the function you give will be called, receiving as parameter
   * the error contents, and a Future equivalent to the one your
   * function returns will be returned.
   */
  // promise-primitive: a Future wraps a promise, so its combinators chain on that promise
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  recoverWith(f: (err: any) => Future<T>): Future<T> {
    return new Future<T>(this.promise.catch(err => f(err).promise))
  }

  /**
   * Transform this value to another value type.
   * Enables fluent-style programming by chaining calls.
   */
  transform<U>(fn: (x: Future<T>) => U): U {
    return fn(this)
  }
}
