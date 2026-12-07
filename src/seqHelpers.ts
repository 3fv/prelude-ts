import { isDefined } from "@3fv/guard"
import { Option } from "./Option.js"
import {
  Ordering,
  ToOrderable,
  WithEquality,
  DescendingOrderable
} from "./comparison.js"
import { HashMap } from "./HashMap.js"
import { Seq } from "./Seq.js"
import { Collection } from "./Collection.js"
import { ConsStream, Stream } from "./Stream.js"
import { Lazy } from "./Lazy.js"
import { HashSet } from "./HashSet.js"

/**
 * The only element of a collection of the given size, if it has exactly one.
 */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export function singleOf<T>(
  size: number,
  values: () => Iterator<T>
): Option<T> {
  return size === 1 ? Option.of(values().next().value) : Option.none<T>()
}

/**
 * A collection which can tell its size.
 */
export interface Sized {
  /** The number of elements. */
  length(): number
}

/**
 * Tells whether `other` equals the shared empty instance `empty`: it is of the
 * same kind, and it is that instance or has no elements.
 */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export function equalsEmpty(
  other: Sized,
  isSameKind: boolean,
  empty: object
): boolean {
  return isSameKind && (<any>other === empty || other.length() === 0)
}

/**
 * An iterator over the elements of `first`, which are followed through the tails.
 */
// any-boundary: an exhausted iterator result has no value
export function iterateSeq<T>(first: Seq<T>): Iterator<T> {
  let item = first
  return {
    next(): IteratorResult<T> {
      if (item.isEmpty()) {
        return { done: true, value: <any>undefined }
      }
      const value = item.head().get()
      item = <Seq<T>>item.tail().get()
      return { done: false, value }
    }
  }
}

/**
 * @hidden
 */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export function shuffle(array: any[]) {
  // https://stackoverflow.com/a/2450976/516188
  let currentIndex = array.length,
    temporaryValue,
    randomIndex

  // While there remain elements to shuffle...
  while (0 !== currentIndex) {
    // Pick a remaining element...
    randomIndex = Math.floor(Math.random() * currentIndex)
    currentIndex -= 1

    // And swap it with the current element.
    temporaryValue = array[currentIndex]
    array[currentIndex] = array[randomIndex]
    array[randomIndex] = temporaryValue
  }

  return array
}

/**
 * @hidden
 */
export function arrangeBy<T, K>(
  collection: Collection<T>,
  getKey: (v: T) => K & WithEquality
): Option<HashMap<K, T>> {
  return Option.of(collection.groupBy(getKey).mapValues(v => v.single()))
    .filter(map => !map.anyMatch((k, v) => v.isNone()))
    .map(map => map.mapValues(v => v.getOrThrow()))
}

/**
 * @hidden
 */
export function seqHasTrueEquality<T>(seq: Seq<T>): boolean {
  return seq.find(x => isDefined(x)).hasTrueEquality()
}

/**
 * @hidden
 */
export function zipWithIndex<T>(seq: Seq<T>): Seq<[T, number]> {
  return seq.zip<number>(Stream.iterate(0, i => i + 1))
}

/**
 * @hidden
 */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export function sortOn<T>(
  seq: Seq<T>,
  getKeys: Array<ToOrderable<T> | DescendingOrderable<T>>
): Seq<T> {
  return seq.sortBy((x, y) => {
    for (const getKey of getKeys) {
      const descending = !!(<any>getKey).desc,
        toOrderable = descending
          ? (<DescendingOrderable<T>>getKey).desc
          : <ToOrderable<T>>getKey,
        a = toOrderable(x),
        b = toOrderable(y)
      if (a === b) {
        continue
      }
      return (descending ? a < b : a > b) ? Ordering.GT : Ordering.LT
    }
    return Ordering.EQ
  })
}

/**
 * @hidden
 */
export function distinctBy<T, U>(
  seq: Collection<T>,
  keyExtractor: (x: T) => U & WithEquality
): Collection<T> {
  let knownKeys = HashSet.empty<U>()
  return seq.filter(x => {
    const key = keyExtractor(x),
      r = knownKeys.contains(key)
    if (!r) {
      knownKeys = knownKeys.add(key)
    }
    return !r
  })
}

/** The type of the property `K` of an element, or of the element's items when it is an array. */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export type PluckKeyValue<T, K extends keyof T> =
  T extends Array<any>
    ? K extends keyof T
      ? T[K]
      : never
    : K extends keyof T
      ? T[K]
      : never

/** A function reading the property `key` of its argument. */
// unknown-boundary: the elements of a plucked sequence are any non-null value
export function plucker<
  T extends NonNullable<unknown>,
  K extends keyof T,
  V extends PluckKeyValue<T, K>
>(key: K): (x: T) => V {
  return (x: T) => x[key] as V
}

/** The value of the property `key` of every element. */
export function pluck<T, K extends keyof T, V extends PluckKeyValue<T, K>>(
  seq: Seq<T>,
  key: K
): Seq<V> {
  return Stream.of(...seq.toArray().map(plucker<T, K, V>(key)))
}

/**
 * The element whose sortable value beats the sortable values of the elements
 * before it, according to `isBetter`; the first one wins ties.
 */
function bestOn<T>(
  coll: Collection<T>,
  getSortable: ToOrderable<T>,
  isBetter: (
    cur: ReturnType<ToOrderable<T>>,
    best: ReturnType<ToOrderable<T>>
  ) => boolean
): Option<T> {
  if (coll.isEmpty()) {
    return Option.none<T>()
  }
  const iter = coll[Symbol.iterator]()
  let step = iter.next()
  let val = getSortable(step.value)
  let result = step.value
  while (!(step = iter.next()).done) {
    const curVal = getSortable(step.value)
    if (isBetter(curVal, val)) {
      val = curVal
      result = step.value
    }
  }
  return Option.of(result)
}

/**
 * @hidden
 */
export function minBy<T>(
  coll: Collection<T>,
  compare: (v1: T, v2: T) => Ordering
): Option<T> {
  return coll.reduce((v1, v2) => (compare(v1, v2) > 0 ? v2 : v1))
}

/**
 * @hidden
 */
export function minOn<T>(
  coll: Collection<T>,
  getSortable: ToOrderable<T>
): Option<T> {
  return bestOn(coll, getSortable, (cur, best) => cur < best)
}

/**
 * @hidden
 */
export function maxBy<T>(
  coll: Collection<T>,
  compare: (v1: T, v2: T) => Ordering
): Option<T> {
  return coll.reduce((v1, v2) => (compare(v1, v2) < 0 ? v2 : v1))
}

/**
 * @hidden
 */
export function maxOn<T>(
  coll: Collection<T>,
  getSortable: ToOrderable<T>
): Option<T> {
  return bestOn(coll, getSortable, (cur, best) => cur > best)
}

/**
 * @hidden
 */
export function sumOn<T>(
  coll: Collection<T>,
  getNumber: (v: T) => number
): number {
  return coll.foldLeft(0, (soFar, cur) => soFar + getNumber(cur))
}

/**
 * @hidden
 */
export function reduce<T>(
  coll: Collection<T>,
  combine: (v1: T, v2: T) => T
): Option<T> {
  if (coll.isEmpty()) {
    return Option.none<T>()
  }
  const iter = coll[Symbol.iterator]()
  let step = iter.next()
  let result = step.value
  while (!(step = iter.next()).done) {
    result = combine(result, step.value)
  }
  return Option.of(result)
}

/**
 * @hidden
 */
export function sliding<T>(seq: Seq<T>, count: number): Stream<Seq<T>> {
  // in a way should get better performance with Seq.splitAt instead
  // of Seq.take+Seq.drop, but we should be lazy and not hold another
  // version of the sequence in memory (though for linked list it's free,
  // it's not the case for Vector)
  return seq.isEmpty()
    ? Stream.empty<Seq<T>>()
    : new ConsStream(
        seq.take(count),
        Lazy.of(() => sliding(seq.drop(count), count))
      )
}

/**
 * @hidden
 */
// any-boundary: elements of any type flow through the helpers shared by the sequences
export function removeAll<T>(
  seq: Seq<T>,
  elts: Iterable<T & WithEquality>
): Seq<T> {
  const toRemove = HashSet.ofIterable(elts)
  // I know T must have equality since the parameter has it and is the same type.
  return <Seq<T>>(
    (<any>(
      (<Seq<T & WithEquality>>(<any>seq)).filter(x => !toRemove.contains(x))
    ))
  )
}
