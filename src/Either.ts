/**
 * The [[Either]] type represents an alternative between two value types.
 * A "left" value which is also conceptually tied to a failure,
 * or a "right" value which is conceptually tied to success.
 *
 * The code is organized through the class [[Left]], the class [[Right]],
 * and the type alias [[Either]] (Left or Right).
 *
 * Finally, "static" functions on Option are arranged in the class
 * [[EitherStatic]] and are accessed through the global constant Either.
 *
 * Examples:
 *
 *     Either.right<number,number>(5);
 *     Either.left<number,number>(2);
 *     Either.right<number,number>(5).map(x => x*2);
 *
 * Left has the extra [[Left.getLeft]] method that [[Right]] doesn't have.
 * Right has the extra [[Right.get]] method that [[Left]] doesn't have.
 */

import { Value, inspect } from "./Value.js"
import { Option } from "./Option.js"
import { LinkedList } from "./LinkedList.js"
import { Vector } from "./Vector.js"
import {
  WithEquality,
  areEqual,
  hasTrueEquality,
  getHashCode
} from "./comparison.js"
import { contractTrueEquality } from "./contract.js"

/** Returns its argument. */
function identity<T>(x: T): T {
  return x
}

/** Tells whether the value an either holds has semantic equality. */
// any-boundary: the wrapped value and the failure are of any type, chosen by the caller
function holdsTrueEquality(value: any): boolean {
  return value && value.hasTrueEquality
    ? value.hasTrueEquality()
    : hasTrueEquality(value).getOrElse(true)
}

/** The value held by an either, whichever side it is. */
// any-boundary: the wrapped value and the failure are of any type, chosen by the caller
function valueOfEither(either: Either<any, any>): any {
  return either.isRight() ? either.get() : either.getLeft()
}

/** Tells whether `other` is an either of the same side as `self` holding an equal value. */
// any-boundary: the wrapped value and the failure are of any type, chosen by the caller
function eitherEquals(
  self: Left<any, any> | Right<any, any>,
  other: Either<any, any>,
  isRight: boolean
): boolean {
  if (<any>other === self) {
    return true
  }
  if (!other || !other.isRight || other.isRight() !== isRight) {
    return false
  }
  contractTrueEquality("Either.equals", self, other)
  return areEqual(valueOfEither(self), valueOfEither(other))
}

/**
 * The functions `match` calls: one for the value of a left, one for the value
 * of a right.
 */
export interface EitherMatchCases<L, R, U> {
  /** Called with the value of a left. */
  Left: (v: L) => U
  /** Called with the value of a right. */
  Right: (v: R) => U
}

/**
 * Holds the "static methods" for [[Either]]
 */
export class EitherStatic {
  /**
   * Constructs an Either containing a left value which you give.
   */
  left<L, R>(val: L): Either<L, R> {
    return new Left<L, R>(val)
  }

  /**
   * Constructs an Either containing a right value which you give.
   */
  right<L, R>(val: R): Either<L, R> {
    return new Right<L, R>(val)
  }

  /**
   * Curried type guard for Either
   * Sometimes needed also due to https://github.com/Microsoft/TypeScript/issues/20218
   *
   *     Vector.of(Either.right<number,number>(2), Either.left<number,number>(1))
   *         .filter(Either.isLeft)
   *         .map(o => o.getLeft())
   *     => Vector.of(1)
   */
  isLeft<L, R>(e: Either<L, R>): e is Left<L, R> {
    return e.isLeft()
  }

  /**
   * Curried type guard for Either
   * Sometimes needed also due to https://github.com/Microsoft/TypeScript/issues/20218
   *
   *     Vector.of(Either.right<number,number>(2), Either.left<number,number>(1))
   *         .filter(Either.isRight)
   *         .map(o => o.get())
   *     => Vector.of(2)
   */
  isRight<L, R>(e: Either<L, R>): e is Right<L, R> {
    return e.isRight()
  }

  /**
   * Turns a list of eithers in an either containing a list of items.
   * Useful in many contexts.
   *
   *     Either.sequence(Vector.of(
   *         Either.right<number,number>(1),
   *         Either.right<number,number>(2)));
   *     => Either.right(Vector.of(1,2))
   *
   * But if a single element is Left, everything is discarded:
   *
   *     Either.sequence(Vector.of(
   *           Either.right<number,number>(1),
   *           Either.left<number,number>(2),
   *           Either.left<number,number>(3)));
   *     => Either.left(2)
   *
   * Also see [[EitherStatic.traverse]]
   */
  sequence<L, R>(elts: Iterable<Either<L, R>>): Either<L, Vector<R>> {
    return Either.traverse(elts, identity)
  }

  /**
   * Takes a list, a function that can transform list elements
   * to eithers, then return an either containing a list of
   * the transformed elements.
   *
   *     const getUserById: (x:number)=>Either<string,string> = x => x > 0 ?
   *         Either.right("user" + x.toString()) : Either.left("invalid id!");
   *     Either.traverse([4, 3, 2], getUserById);
   *     => Either.right(Vector.of("user4", "user3", "user2"))
   *
   * But if a single element results in Left, everything is discarded:
   *
   *     const getUserById: (x:number)=>Either<string,string> = x => x > 0 ?
   *         Either.right("user" + x.toString()) : Either.left("invalid id!");
   *     Either.traverse([4, -3, 2], getUserById);
   *     => Either.left("invalid id!")
   *
   * Also see [[EitherStatic.sequence]]
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  // any-boundary: the shared empty instance serves every element type
  traverse<T, L, R>(
    elts: Iterable<T>,
    fn: (x: T) => Either<L, R>
  ): Either<L, Vector<R>> {
    let r = Vector.empty<R>()
    const iterator = elts[Symbol.iterator]()
    let curItem = iterator.next()
    while (!curItem.done) {
      const v = fn(curItem.value)
      if (v.isLeft()) {
        return <any>v
      }
      r = r.append(v.get())
      curItem = iterator.next()
    }
    return Either.right<L, Vector<R>>(r)
  }
  // jscpd:ignore-end

  /**
   * Turns a list of eithers in an either containing a list of items.
   * Compared to [[EitherStatic.sequence]], sequenceAcc 'accumulates'
   * the errors, instead of short-circuiting on the first error.
   *
   *     Either.sequenceAcc(Vector.of(
   *         Either.right<number,number>(1),
   *         Either.right<number,number>(2)));
   *     => Either.right(Vector.of(1,2))
   *
   * But if a single element is Left, you get all the lefts:
   *
   *     Either.sequenceAcc(Vector.of(
   *           Either.right<number,number>(1),
   *           Either.left<number,number>(2),
   *           Either.left<number,number>(3)));
   *     => Either.left(Vector.of(2,3))
   */
  sequenceAcc<L, R>(
    elts: Iterable<Either<L, R>>
  ): Either<Vector<L>, Vector<R>> {
    const [lefts, rights] = Vector.ofIterable(elts).partition(Either.isLeft)
    if (lefts.isEmpty()) {
      return Either.right<Vector<L>, Vector<R>>(rights.map(r => r.getOrThrow()))
    }
    return Either.left<Vector<L>, Vector<R>>(lefts.map(l => l.getLeft()))
  }

  /**
   * Applicative lifting for Either.
   * Takes a function which operates on basic values, and turns it
   * in a function that operates on eithers of these values ('lifts'
   * the function). The 2 is because it works on functions taking two
   * parameters.
   *
   *     const lifted = Either.liftA2(
   *         (x:number,y:number) => x+y, {} as string);
   *     lifted(
   *         Either.right<string,number>(5),
   *         Either.right<string,number>(6));
   *     => Either.right(11)
   *
   *     const lifted = Either.liftA2(
   *         (x:number,y:number) => x+y, {} as string);
   *     lifted(
   *         Either.right<string,number>(5),
   *         Either.left<string,number>("bad"));
   *     => Either.left("bad")
   *
   * @param R1 the first right type
   * @param R2 the second right type
   * @param L the left type
   * @param V the new right type as returned by the combining function.
   */
  liftA2<R1, R2, L, V>(
    fn: (v1: R1, v2: R2) => V,
    _leftWitness?: L
  ): (p1: Either<L, R1>, p2: Either<L, R2>) => Either<L, V> {
    return (p1, p2) => p1.flatMap(a1 => p2.map(a2 => fn(a1, a2)))
  }

  /**
   * Applicative lifting for Either. 'p' stands for 'properties'.
   *
   * Takes a function which operates on a simple JS object, and turns it
   * in a function that operates on the same JS object type except which each field
   * wrapped in an Either ('lifts' the function).
   * It's an alternative to [[EitherStatic.liftA2]] when the number of parameters
   * is not two.
   *
   *     const fn = (x:{a:number,b:number,c:number}) => x.a+x.b+x.c;
   *     const lifted = Either.liftAp(fn, {} as number);
   *     lifted({
   *         a: Either.right<number,number>(5),
   *         b: Either.right<number,number>(6),
   *         c: Either.right<number,number>(3)});
   *     => Either.right(14)
   *
   *     const lifted = Either.liftAp<number,{a:number,b:number},number>(
   *         x => x.a+x.b);
   *     lifted({
   *         a: Either.right<number,number>(5),
   *         b: Either.left<number,number>(2)});
   *     => Either.left(2)
   *
   * @param L the left type
   * @param A the object property type specifying the parameters for your function
   * @param B the type returned by your function, returned wrapped in an either by liftAp.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  liftAp<L, A, B>(
    fn: (x: A) => B,
    _leftWitness?: L
  ): (x: { [K in keyof A]: Either<L, A[K]> }) => Either<L, B> {
    return x => {
      const copy: A = <any>{}
      for (const p in x) {
        if (x[p].isLeft()) {
          return <Either<L, B>>(<any>x[p])
        }
        copy[p] = x[p].getOrThrow()
      }
      return Either.right<L, B>(fn(copy))
    }
  }

  /**
   * Applicative lifting for Either. 'p' stands for 'properties'.
   * Compared to [[EitherStatic.liftAp]], liftApAcc 'accumulates'
   * the errors, instead of short-circuiting on the first error.
   *
   * Takes a function which operates on a simple JS object, and turns it
   * in a function that operates on the same JS object type except which each field
   * wrapped in an Either ('lifts' the function).
   * It's an alternative to [[EitherStatic.liftA2]] when the number of parameters
   * is not two.
   *
   *     const fn = (x:{a:number,b:number,c:number}) => x.a+x.b+x.c;
   *     const lifted = Either.liftApAcc(fn, {} as number);
   *     lifted({
   *         a: Either.right<number,number>(5),
   *         b: Either.right<number,number>(6),
   *         c:Either.right<number,number>(3)});
   *     => Either.right(14)
   *
   *     const fn = (x:{a:number,b:number,c:number}) => x.a+x.b+x.c;
   *     const lifted = Either.liftApAcc(fn, {} as number);
   *     lifted({
   *         a: Either.right<number,number>(5),
   *         b: Either.left<number,number>(2),
   *         c: Either.left<number,number>(6)});
   *     => Either.left(Vector.of(2, 6))
   *
   * @param L the left type
   * @param A the object property type specifying the parameters for your function
   * @param B the type returned by your function, returned wrapped in an either by liftAp.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  liftApAcc<L, A, B>(
    fn: (x: A) => B,
    _leftWitness?: L
  ): (x: { [K in keyof A]: Either<L, A[K]> }) => Either<Vector<L>, B> {
    const leftErrs: L[] = []
    return x => {
      const copy: A = <any>{}
      for (const p in x) {
        const field = x[p]
        if (field.isLeft()) {
          leftErrs.push(field.getLeft())
          continue
        }
        copy[p] = x[p].getOrThrow()
      }
      return leftErrs.length === 0
        ? Either.right<Vector<L>, B>(fn(copy))
        : Either.left<Vector<L>, B>(Vector.ofIterable(leftErrs))
    }
  }

  /**
   * Take a partial function (may return undefined or throw),
   * and lift it to return an [[Either]] instead.
   *
   * Note that unlike the [[OptionStatic.lift]] version, if
   * the function returns undefined, the Either.lift version will throw
   * (the Option.lift version returns None()): if you want to do
   * pure side-effects which may throw, you're better off just using
   * javascript try blocks.
   *
   * When using typescript, to help the compiler infer the left type,
   * you can either pass a second parameter like `{} as <type>`, or
   * call with `lift<L,R>(...)`.
   *
   *     const add = Either.lift((x:number,y:number) => x+y, {} as string);
   *     add(1,2);
   *     => Either.right(3)
   *
   *     const undef = Either.lift((x:number,y:number,z:number) => undefined);
   *     undef(1,2,3);
   *     => throws
   *
   *     const throws = Either.lift(() => {throw "x"});
   *     throws();
   *     => Either.left("x")
   */
  // raw-null-guard: a partial function signals no result with undefined, and null is a result
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  lift<T extends any[], L, U>(
    fn: (...args: T) => U,
    _witness?: L
  ): (...args: T) => Either<L, U> {
    return ((...args: T) => {
      try {
        const r = fn(...args)
        if (r !== undefined) {
          return Either.right(r)
        }
      } catch (err) {
        return Either.left(err)
      }
      throw new Error("liftEither got undefined!")
    }) as (...args: T) => Either<L, U>
  }

  /**
   * Take a no-parameter partial function (may return undefined or throw),
   * call it, and return an [[Either]] instead.
   *
   * Note that unlike the [[OptionStatic.try_]] version, if
   * the function returns undefined, this function will throw
   * (the Option.try_ version returns None()): if you want to do
   * pure side-effects which may throw, you're better off just using
   * javascript try blocks.
   *
   * When using typescript, to help the compiler infer the left type,
   * you can either pass a second parameter like `{} as <type>`, or
   * call with `try<L,R>(...)`.
   *
   *     Either.try(Math.random, {} as string);
   *     => Either.right(0.49884723907769635)
   *
   *     Either.try(() => undefined);
   *     => throws
   *
   *     Either.try(() => {throw "x"});
   *     => Either.left("x")
   *
   * Also see [[EitherStatic.lift]], [[OptionStatic.try_]],
   * [[OptionStatic.tryNullable]]
   */
  try<L, T>(fn: () => T, witness: L): Either<L, T>
  try<T, Err extends Error = Error>(fn: () => T): Either<Err, T>
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  try(fn: () => any, _witness: any = undefined) {
    return Either.lift(fn)()
  }
}

/**
 * The Either constant allows to call the either "static" methods
 */
export const Either = new EitherStatic()

/**
 * Either represents an alternative between two value types.
 * A "left" value which is also conceptually tied to a failure,
 * or a "right" value which is conceptually tied to success.
 * "static methods" available through [[EitherStatic]]
 */
export type Either<L, R> = Left<L, R> | Right<L, R>

/**
 * Represents an [[Either]] containing a left value,
 * conceptually tied to a failure.
 * "static methods" available through [[EitherStatic]]
 * @param L the "left" item type 'failure'
 * @param R the "right" item type 'success'
 */
export class Left<L, R> implements Value {
  /**
   * Creates the instance; callers use the static factories.
   *
   * @param value the held value
   */
  constructor(private value: L) {}

  /**
   * @hidden
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  readonly className: "Left" = <any>undefined // https://stackoverflow.com/a/47841595/516188

  /**
   * Returns true since this is a Left
   */
  isLeft(): this is Left<L, R> {
    return true
  }

  /**
   * Returns false since this is a Left
   */
  isRight(): this is Right<L, R> {
    return false
  }

  /**
   * Returns true if this is either is a right and contains the value you give.
   */
  contains(_val: R & WithEquality): boolean {
    return false
  }

  /**
   * If this either is a right, applies the function you give
   * to its contents and build a new right either, otherwise return this.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  map<U>(_fn: (x: R) => U): Either<L, U> {
    return <any>this
  }

  /**
   * If this either is a right, call the function you give with
   * the contents, and return what the function returns, else
   * returns this.
   * This is the monadic bind.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  flatMap<U>(_fn: (x: R) => Either<L, U>): Either<L, U> {
    return <any>this
  }

  /**
   * If this either is a left, call the function you give with
   * the left value and return a new either left with the result
   * of the function, else return this.
   */
  mapLeft<U>(fn: (x: L) => U): Either<U, R> {
    return new Left<U, R>(fn(this.value))
  }

  /**
   * Map the either: you give a function to apply to the value,
   * a function in case it's a left, a function in case it's a right.
   */
  bimap<S, T>(fnL: (x: L) => S, _fnR: (x: R) => T): Either<S, T> {
    return new Left<S, T>(fnL(this.value))
  }

  /**
   * "filter" the either. If it was a Left, it stays a Left.
   * If it was a Right and the predicate you pass returns
   * true for its value, return the either unchanged.
   * But if it was a left and the predicate returns false,
   * return a Left with the value returned by the function
   * passed as second parameter.
   *
   *     Either.right<string,number>(-3)
   *         .filter(x => x >= 0, v => "got negative value: " + v);
   *     => Either.left<string,number>("got negative value: -3")
   */
  filter(_p: (x: R) => boolean, _filterVal: (x: R) => L): Either<L, R> {
    return this
  }

  /**
   * Combines two eithers. If this either is a right, returns it.
   * If it's a left, returns the other one.
   */
  orElse(other: Either<L, R>): Either<L, R> {
    return other
  }

  /**
   * Has no effect if this Either is a right. If it's a left however,
   * the function you give will be called, receiving as parameter
   * the left contents, and an Either equivalent to the one your
   * function returns will be returned.
   */
  recoverWith(recoveryFn: (left: L) => Either<L, R>): Either<L, R> {
    return recoveryFn(this.value)
  }

  /**
   * Execute a side-effecting function if the either
   * is a right; returns the either.
   */
  ifRight(_fn: (x: R) => void): Either<L, R> {
    return this
  }

  /**
   * Execute a side-effecting function if the either
   * is a left; returns the either.
   */
  ifLeft(fn: (x: L) => void): Either<L, R> {
    fn(this.value)
    return this
  }

  /**
   * Handle both branches of the either and return a value
   * (can also be used for side-effects).
   * This is the catamorphism for either.
   *
   *     Either.right<string,number>(5).match({
   *         Left:  x => "left " + x,
   *         Right: x => "right " + x
   *     });
   *     => "right 5"
   */
  match<U>(cases: EitherMatchCases<L, R, U>): U {
    return cases.Left(this.value)
  }

  /**
   * If this either is a right, return its value, else throw
   * an exception.
   * You can optionally pass a message that'll be used as the
   * exception message, or an Error object.
   */
  getOrThrow(errorInfo?: Error | string): R {
    if (typeof errorInfo === "string") {
      throw new Error(errorInfo || "Left.getOrThrow called!")
    }
    throw errorInfo || new Error("Left.getOrThrow called!")
  }

  /**
   * If this either is a right, return its value, else return
   * the value you give.
   */
  getOrElse(other: R): R {
    return other
  }

  /**
   * If this is a right, return its value, else call `fn`
   *
   * @param fn
   */
  getOrCall(fn: () => R): R {
    return fn()
  }

  /**
   * Get the value contained in this left.
   * NOTE: we know it's there, since this method
   * belongs to Left, not Either.
   */
  getLeft(): L {
    return this.value
  }

  /**
   * If this either is a left, return its value, else throw
   * an exception.
   * You can optionally pass a message that'll be used as the
   * exception message.
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  getLeftOrThrow(_message?: string): L {
    return this.value
  }

  /**
   * If this either is a left, return its value, else return
   * the value you give.
   */
  getLeftOrElse(_other: L): L {
    return this.value
  }

  /**
   * If this is a left, return its value, else call `fn`
   *
   * @param fn
   */
  getLeftOrCall(_fn: () => L): L {
    return this.value
  }

  /**
   * Convert this either to an option, conceptually dropping
   * the left (failing) value.
   */
  toOption(): Option<R> {
    return Option.none<R>()
  }
  // jscpd:ignore-end

  /**
   * Convert to a vector. If it's a left, it's the empty
   * vector, if it's a right, it's a one-element vector with
   * the contents of the either.
   */
  toVector(): Vector<R> {
    return Vector.empty<R>()
  }

  /**
   * Convert to a list. If it's a left, it's the empty
   * list, if it's a right, it's a one-element list with
   * the contents of the either.
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  toLinkedList(): LinkedList<R> {
    return LinkedList.empty<R>()
  }

  /**
   * Transform this value to another value type.
   * Enables fluent-style programming by chaining calls.
   */
  transform<U>(converter: (x: Either<L, R>) => U): U {
    return converter(this)
  }

  /** Tells whether the held value has semantic equality (`equals` and `hashCode`) or is a primitive. */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  hasTrueEquality(): boolean {
    return holdsTrueEquality(this.value)
  }

  /**
   * Get a number for that object. Two different values
   * may get the same number, but one value must always get
   * the same number. The formula can impact performance.
   */
  hashCode(): number {
    return getHashCode(this.value)
  }

  /**
   * Two objects are equal if they represent the same value,
   * regardless of whether they are the same object physically
   * in memory.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  equals(other: Either<L & WithEquality, R & WithEquality>): boolean {
    return eitherEquals(this, other, false)
  }
  // jscpd:ignore-end

  /**
   * Get a human-friendly string representation of that value.
   */
  toString(): string {
    return "Left(" + this.value + ")"
  }

  /**
   * Used by the node REPL to display values.
   */
  [inspect](): string {
    return this.toString()
  }
}

/**
 * Represents an [[Either]] containing a success value,
 * conceptually tied to a success.
 * "static methods" available through [[EitherStatic]]
 * @param L the "left" item type 'failure'
 * @param R the "right" item type 'success'
 */
export class Right<L, R> implements Value {
  /**
   * Creates the instance; callers use the static factories.
   *
   * @param value the held value
   */
  constructor(private value: R) {}

  /**
   * @hidden
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  readonly className: "Right" = <any>undefined // https://stackoverflow.com/a/47841595/516188

  /**
   * Returns false since this is a Right
   */
  isLeft(): this is Left<L, R> {
    return false
  }

  /**
   * Returns true since this is a Right
   */
  isRight(): this is Right<L, R> {
    return true
  }

  /**
   * Returns true if this is either is a right and contains the value you give.
   */
  contains(val: R & WithEquality): boolean {
    return areEqual(this.value, val)
  }

  /**
   * If this either is a right, applies the function you give
   * to its contents and build a new right either, otherwise return this.
   */
  map<U>(fn: (x: R) => U): Either<L, U> {
    return new Right<L, U>(fn(this.value))
  }

  /**
   * If this either is a right, call the function you give with
   * the contents, and return what the function returns, else
   * returns this.
   * This is the monadic bind.
   */
  flatMap<U>(fn: (x: R) => Either<L, U>): Either<L, U> {
    return fn(this.value)
  }

  /**
   * If this either is a left, call the function you give with
   * the left value and return a new either left with the result
   * of the function, else return this.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  mapLeft<U>(_fn: (x: L) => U): Either<U, R> {
    return <any>this
  }

  /**
   * Map the either: you give a function to apply to the value,
   * a function in case it's a left, a function in case it's a right.
   */
  bimap<S, T>(fnL: (x: L) => S, fnR: (x: R) => T): Either<S, T> {
    return new Right<S, T>(fnR(this.value))
  }

  /**
   * "filter" the either. If it was a Left, it stays a Left.
   * If it was a Right and the predicate you pass returns
   * true for its value, return the either unchanged.
   * But if it was a left and the predicate returns false,
   * return a Left with the value returned by the function
   * passed as second parameter.
   *
   *     Either.right<string,number>(-3)
   *         .filter(x => x >= 0, v => "got negative value: " + v);
   *     => Either.left<string,number>("got negative value: -3")
   */
  filter(p: (x: R) => boolean, filterVal: (x: R) => L): Either<L, R> {
    if (p(this.value)) {
      return this
    }
    return new Left(filterVal(this.value))
  }

  /**
   * Combines two eithers. If this either is a right, returns it.
   * If it's a left, returns the other one.
   */
  orElse(_other: Either<L, R>): Either<L, R> {
    return this
  }

  /**
   * Has no effect if this Either is a right. If it's a left however,
   * the function you give will be called, receiving as parameter
   * the left contents, and an Either equivalent to the one your
   * function returns will be returned.
   */
  recoverWith(_recoveryFn: (left: L) => Either<L, R>): Either<L, R> {
    return this
  }

  /**
   * Execute a side-effecting function if the either
   * is a right; returns the either.
   */
  ifRight(fn: (x: R) => void): Either<L, R> {
    fn(this.value)
    return this
  }

  /**
   * Execute a side-effecting function if the either
   * is a left; returns the either.
   */
  ifLeft(_fn: (x: L) => void): Either<L, R> {
    return this
  }

  /**
   * Handle both branches of the either and return a value
   * (can also be used for side-effects).
   * This is the catamorphism for either.
   *
   *     Either.right<string,number>(5).match({
   *         Left:  x => "left " + x,
   *         Right: x => "right " + x
   *     });
   *     => "right 5"
   */
  match<U>(cases: EitherMatchCases<L, R, U>): U {
    return cases.Right(this.value)
  }

  /**
   * Get the value contained in this right.
   * NOTE: we know it's there, since this method
   * belongs to Right, not Either.
   */
  get(): R {
    return this.value
  }

  /**
   * If this either is a right, return its value, else throw
   * an exception.
   * You can optionally pass a message that'll be used as the
   * exception message, or an Error object.
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  getOrThrow(_errorInfo?: Error | string): R {
    return this.value
  }

  /**
   * If this either is a right, return its value, else return
   * the value you give.
   */
  getOrElse(_other: R): R {
    return this.value
  }

  /**
   * If this is a right, return its value, else call `fn`
   *
   * @param fn
   */
  getOrCall(_fn: () => R): R {
    return this.value
  }

  /**
   * If this either is a left, return its value, else throw
   * an exception.
   * You can optionally pass a message that'll be used as the
   * exception message.
   */
  getLeftOrThrow(message?: string): L {
    throw message || "Left.getOrThrow called!"
  }
  // jscpd:ignore-end

  /**
   * If this either is a left, return its value, else return
   * the value you give.
   */
  getLeftOrElse(other: L): L {
    return other
  }

  /**
   * If this is a left, return its value, else call `fn`
   *
   * @param fn
   */
  getLeftOrCall(fn: () => L): L {
    return fn()
  }

  /**
   * Convert this either to an option, conceptually dropping
   * the left (failing) value.
   */
  toOption(): Option<R> {
    return Option.of(this.value)
  }

  /**
   * Convert to a vector. If it's a left, it's the empty
   * vector, if it's a right, it's a one-element vector with
   * the contents of the either.
   */
  toVector(): Vector<R> {
    return Vector.of(this.value)
  }

  /**
   * Convert to a list. If it's a left, it's the empty
   * list, if it's a right, it's a one-element list with
   * the contents of the either.
   */
  toLinkedList(): LinkedList<R> {
    return LinkedList.of(this.value)
  }

  /**
   * Transform this value to another value type.
   * Enables fluent-style programming by chaining calls.
   */
  transform<U>(converter: (x: Either<L, R>) => U): U {
    return converter(this)
  }

  /** Tells whether the held value has semantic equality (`equals` and `hashCode`) or is a primitive. */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  hasTrueEquality(): boolean {
    return holdsTrueEquality(this.value)
  }

  /**
   * Get a number for that object. Two different values
   * may get the same number, but one value must always get
   * the same number. The formula can impact performance.
   */
  hashCode(): number {
    return getHashCode(this.value)
  }

  /**
   * Two objects are equal if they represent the same value,
   * regardless of whether they are the same object physically
   * in memory.
   */
  // any-boundary: the wrapped value and the failure are of any type, chosen by the caller
  equals(other: Either<L & WithEquality, R & WithEquality>): boolean {
    return eitherEquals(this, other, true)
  }

  /**
   * Get a human-friendly string representation of that value.
   */
  toString(): string {
    return "Right(" + this.value + ")"
  }

  /**
   * Used by the node REPL to display values.
   */
  [inspect](): string {
    return this.toString()
  }
}
