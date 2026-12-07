// noinspection DuplicatedCode

import { ISet, isSortOnSpec, SortBySpec, SortOnSpec } from "./ISet.js"
import { Vector } from "./Vector.js"
import { HashMap } from "./HashMap.js"
import { LinkedList } from "./LinkedList.js"
import { Option } from "./Option.js"
import {
  areEqual,
  getHashCode,
  hasEquals,
  HasEquals,
  Ordering,
  ToOrderable,
  WithEquality
} from "./comparison.js"
import * as SeqHelpers from "./seqHelpers.js"
import { contractTrueEquality } from "./contract.js"
import { inspect } from "./Value.js"
import { ToString } from "./ToString.js"
import { toStringHelper } from "./toStringUtils.js"
import hamt from "./internal/hamt-plus/hamt.js"
// const hamt: any = require("hamt_plus");

/**
 * An unordered collection of values, where no two values
 * may be equal. A value can only be present once.
 * @param T the item type
 */
export class HashSet<T extends ToString> implements ISet<T> {
  /**
   * @hidden
   * @param hamt the persistent hash trie holding the entries
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  protected constructor(protected hamt: any) {}

  /**
   * The empty hashset.
   * @param T the item type
   */
  static empty<T>(): HashSet<T> {
    return <EmptyHashSet<T>>emptyHashSet
  }

  /**
   * Build a hashset from any iterable, which means also
   * an array for instance.
   * @param T the item type
   */
  static ofIterable<T>(elts: Iterable<T & WithEquality>): HashSet<T> {
    return new EmptyHashSet<T>().addAll(elts)
  }

  /**
   * Build a hashset from a series of items (any number, as parameters)
   * @param T the item type
   */
  static of<T>(...arr: Array<T & WithEquality>): HashSet<T> {
    return HashSet.ofIterable(arr)
  }

  /**
   * Curried predicate to find out whether the HashSet is empty.
   *
   *     Vector.of(HashSet.of(1), HashSet.empty<number>())
   *         .filter(HashSet.isEmpty)
   *     => Vector.of(HashSet.empty<number>())
   */
  static isEmpty<T>(v: HashSet<T>): boolean {
    return v.isEmpty()
  }

  /**
   * Curried predicate to find out whether the HashSet is empty.
   *
   *     Vector.of(HashSet.of(1), HashSet.empty<number>())
   *         .filter(HashSet.isNotEmpty)
   *     => Vector.of(HashSet.of(1))
   */
  static isNotEmpty<T>(v: HashSet<T>): boolean {
    return !v.isEmpty()
  }

  /**
   * Implementation of the Iterator interface.
   */
  [Symbol.iterator](): Iterator<T> {
    return this.hamt.keys()
  }

  /**
   * Add an element to this set.
   */
  add(elt: T & WithEquality): HashSet<T> {
    return new HashSet<T>(this.hamt.set(elt, elt))
  }

  /** Adds the elements of an array to the set. */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  protected addAllArray(elts: Array<T & WithEquality>): HashSet<T> {
    return new HashSet<T>(this.hamt.mutate(addArrayToTrie(elts)))
  }

  /**
   * Add multiple elements to this set.
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  addAll(elts: Iterable<T & WithEquality>): HashSet<T> {
    if (Array.isArray(elts)) {
      return this.addAllArray(elts)
    }
    return new HashSet<T>(this.hamt.mutate(addIterableToTrie(elts)))
  }

  /**
   * Returns true if the element you give is present in
   * the set, false otherwise.
   */
  contains(elt: T & WithEquality): boolean {
    return this.hamt.has(elt)
  }

  /**
   * Return a new collection where each element was transformed
   * by the mapper function you give.
   * The resulting set may be smaller than the source.
   */
  map<U>(mapper: (v: T) => U & WithEquality): HashSet<U> {
    return this.hamt.fold(
      (acc: HashSet<U>, value: T & WithEquality, _key: T & WithEquality) => {
        return acc.add(mapper(value))
      },
      HashSet.empty()
    )
  }

  /**
   * Apply the mapper function on every element of this collection.
   * The mapper function returns an Option; if the Option is a Some,
   * the value it contains is added to the result Collection, if it's
   * a None, the value is discarded.
   *
   *     HashSet.of(1,2,6).mapOption(x => x%2===0 ?
   *         Option.of(x+1) : Option.none<number>())
   *     => HashSet.of(3, 7)
   */
  mapOption<U>(mapper: (v: T) => Option<U & WithEquality>): HashSet<U> {
    return this.hamt.fold(
      (acc: HashSet<U>, value: T & WithEquality, _key: T & WithEquality) => {
        const val = mapper(value)
        return val.isSome() ? acc.add(val.get()) : acc
      },
      HashSet.empty()
    )
  }

  /**
   * Call a function for element in the collection.
   */
  forEach(fun: (x: T) => void): HashSet<T> {
    for (const value of this.hamt.values()) {
      fun(value)
    }
    return this
  }

  /**
   * Calls the function you give for each item in the set,
   * your function returns a set, all the sets are
   * merged.
   */
  flatMap<U>(mapper: (v: T) => HashSet<U & WithEquality>): HashSet<U> {
    return this.foldLeft(HashSet.empty<U>(), (soFar, cur) =>
      soFar.addAll(mapper(cur))
    )
  }

  /**
   * Call a predicate for each element in the collection,
   * build a new collection holding only the elements
   * for which the predicate returned true.
   */
  filter<U extends T>(fn: (v: T) => v is U): HashSet<U>
  filter(predicate: (v: T) => boolean): HashSet<T>
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  filter(predicate: (v: T) => boolean): HashSet<T> {
    return new HashSet<T>(
      this.hamt.emptyLike().mutate((h: any) => {
        for (const value of this.hamt.values()) {
          if (predicate(value)) {
            h.set(value, value)
          }
        }
      })
    )
  }

  /**
   * Search for an item matching the predicate you pass,
   * return Option.Some of that element if found,
   * Option.None otherwise.
   * We name the method findAny instead of find to emphasize
   * that there is not ordering in a hashset.
   *
   *     HashSet.of(1,2,3).findAny(x => x>=3)
   *     => Option.of(3)
   *
   *     HashSet.of(1,2,3).findAny(x => x>=4)
   *     => Option.none<number>()
   */
  findAny(predicate: (v: T) => boolean): Option<T> {
    for (const value of this.hamt.values()) {
      if (predicate(value)) {
        return Option.of(value)
      }
    }
    return Option.none<T>()
  }

  /**
   * Reduces the collection to a single value using the
   * associative binary function you give. Since the function
   * is associative, order of application doesn't matter.
   *
   * Example:
   *
   *     HashSet.of(1,2,3).fold(0, (a,b) => a + b);
   *     => 6
   */
  fold(zero: T, fn: (v1: T, v2: T) => T): T {
    return this.foldLeft(zero, fn)
  }

  /**
   * Reduces the collection to a single value.
   * Left-associative.
   * No guarantees for the order of items in a hashset!
   *
   * Example:
   *
   *     HashSet.of("a", "bb", "ccc").foldLeft(0, (soFar,item) => soFar+item.length);
   *     => 6
   *
   * @param zero The initial value
   * @param fn A function taking the previous value and
   *           the current collection item, and returning
   *           an updated value.
   */
  foldLeft<U>(zero: U, fn: (soFar: U, cur: T) => U): U {
    return this.hamt.fold(
      (acc: U, v: T & WithEquality, _k: T & WithEquality) => fn(acc, v),
      zero
    )
  }

  /**
   * Reduces the collection to a single value.
   * Right-associative.
   * No guarantees for the order of items in a hashset!
   *
   * Example:
   *
   *     HashSet.of("a", "bb", "ccc").foldRight(0, (item,soFar) => soFar+item.length);
   *     => 6
   *
   * @param zero The initial value
   * @param fn A function taking the current collection item and
   *           the previous value , and returning
   *           an updated value.
   */
  foldRight<U>(zero: U, fn: (cur: T, soFar: U) => U): U {
    return this.foldLeft(zero, (cur, soFar) => fn(soFar, cur))
  }

  /**
   * Converts this set to an array. Since a Set is not ordered
   * and since this method returns a JS array, it can be awkward
   * to get an array sorted in the way you'd like. So you can pass
   * an optional sorting function too.
   *
   *     HashSet.of(1,2,3).toArray().sort()
   *     => [1,2,3]
   *
   *     HashSet.of(1,2,3).toArray({sortOn:x=>x})
   *     => [1,2,3]
   *
   *     HashSet.of(1,2,3).toArray({sortBy:(x,y)=>x-y})
   *     => [1,2,3]
   *
   * You can also pass an array in sortOn, listing lambdas to
   * several fields to sort by those fields, and also {desc:lambda}
   * to sort by some fields descending.
   */
  toArray(sort?: SortOnSpec<T> | SortBySpec<T>): Array<T & WithEquality> {
    if (!sort) {
      return Array.from<T & WithEquality>(this.hamt.keys())
    }
    if (isSortOnSpec(sort)) {
      const sortOn = sort.sortOn instanceof Array ? sort.sortOn : [sort.sortOn]
      return Vector.ofIterable<T & WithEquality>(this.hamt.keys())
        .sortOn(...sortOn)
        .toArray()
    }
    return Array.from<T & WithEquality>(this.hamt.keys()).sort(sort.sortBy)
  }

  /**
   * Converts this set to an vector
   */
  toVector(): Vector<T & WithEquality> {
    return Vector.ofIterable<T & WithEquality>(this.hamt.keys())
  }

  /**
   * Converts this set to an list
   */
  toLinkedList(): LinkedList<T & WithEquality> {
    return LinkedList.ofIterable<T & WithEquality>(this.hamt.keys())
  }

  /**
   * Returns the number of elements in the set.
   */
  length(): number {
    return this.hamt.size
  }

  /**
   * If the collection contains a single element,
   * return Some of its value, otherwise return None.
   */
  single(): Option<T> {
    return SeqHelpers.singleOf(this.hamt.size, () => this.hamt.keys())
  }

  /**
   * true if the set is empty, false otherwise.
   */
  isEmpty(): boolean {
    return this.hamt.size === 0
  }

  /**
   * Returns a new Set containing the difference
   * between this set and the other Set passed as parameter.
   * also see [[HashSet.intersect]]
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  diff(elts: ISet<T & WithEquality>): HashSet<T> {
    return new HashSet<T>(
      this.hamt.fold(
        (acc: any, v: T & WithEquality, k: T & WithEquality) =>
          elts.contains(k) ? acc : acc.set(k, k),
        hamt.empty
      )
    )
  }

  /**
   * Returns a new Set containing the intersection
   * of this set and the other Set passed as parameter
   * (the elements which are common to both sets)
   * also see [[HashSet.diff]]
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  intersect(other: ISet<T & WithEquality>): HashSet<T> {
    return new HashSet<T>(
      this.hamt.fold(
        (acc: any, v: T & WithEquality, k: T & WithEquality) =>
          other.contains(k) ? acc.set(k, k) : acc,
        hamt.empty
      )
    )
  }

  /** Tells whether every element of this set is in the other set. */
  isSubsetOf(other: ISet<T & WithEquality>): boolean {
    return this.allMatch((x: T) => other.contains(<T & WithEquality>x))
  }

  /**
   * Returns a new set with the element you give removed
   * if it was present in the set.
   */
  remove(elt: T & WithEquality): HashSet<T> {
    return new HashSet<T>(this.hamt.remove(elt))
  }

  /**
   * Returns a new set with all the elements of the current
   * Set, minus the elements of the iterable you give as a parameter.
   * If you call this function with a HashSet as parameter,
   * rather call 'diff', as it'll be faster.
   */
  removeAll(elts: Iterable<T & WithEquality>): HashSet<T> {
    return this.diff(HashSet.ofIterable<T & WithEquality>(elts))
  }

  /**
   * Returns true if the predicate returns true for all the
   * elements in the collection.
   */
  allMatch(predicate: (v: T) => boolean): boolean {
    for (const value of this.hamt.values()) {
      if (!predicate(value)) {
        return false
      }
    }
    return true
  }

  /**
   * Returns true if there the predicate returns true for any
   * element in the collection.
   */
  anyMatch(predicate: (v: T) => boolean): boolean {
    for (const value of this.hamt.values()) {
      if (predicate(value)) {
        return true
      }
    }
    return false
  }

  /**
   * Group elements in the collection using a classifier function.
   * Elements are then organized in a map. The key is the value of
   * the classifier, and in value we get the list of elements
   * matching that value.
   *
   * also see [[HashSet.arrangeBy]]
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  groupBy<C>(classifier: (v: T) => C & WithEquality): HashMap<C, HashSet<T>> {
    // make a singleton set with the same equality as this
    const singletonHamtSet = (v: T) => this.hamt.emptyLike().set(v, v),
      // merge two mutable hamt sets, but I know the second has only 1 elt
      mergeSets = (v1: any, v2: any) => {
        const k = v2.keys().next().value
        v1.set(k, k)
        return v1
      }
    return this.hamt
      .fold(
        // fold operation: combine a new value from the set with the accumulator
        (acc: HashMap<C, any>, v: T & WithEquality, _k: T & WithEquality) =>
          acc.putWithMerge(
            classifier(v),
            singletonHamtSet(v).beginMutation(),
            mergeSets
          ),
        // fold accumulator: the empty hashmap
        HashMap.empty()
      )
      .mapValues((h: any) => new HashSet<T>(h.endMutation()))
  }

  /**
   * Matches each element with a unique key that you extract from it.
   * If the same key is present twice, the function will return None.
   *
   * also see [[HashSet.groupBy]]
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  arrangeBy<K>(getKey: (v: T) => K & WithEquality): Option<HashMap<K, T>> {
    return SeqHelpers.arrangeBy<T, K>(this, getKey)
  }

  /**
   * Returns a pair of two sets; the first one
   * will only contain the items from this sets for
   * which the predicate you give returns true, the second
   * will only contain the items from this collection where
   * the predicate returns false.
   *
   *     HashSet.of(1,2,3,4).partition(x => x%2===0)
   *     => [HashSet.of(2,4), HashSet.of(1,3)]
   */
  // type-refinement: the second part of a partition by a type guard is, by definition, what the guard excludes
  partition<U extends T>(
    predicate: (v: T) => v is U
  ): [HashSet<U>, HashSet<Exclude<T, U>>]
  partition(predicate: (x: T) => boolean): [HashSet<T>, HashSet<T>]
  partition(predicate: (v: T) => boolean): [HashSet<T>, HashSet<T>] {
    const r1 = this.hamt.emptyLike().beginMutation(),
      r2 = this.hamt.emptyLike().beginMutation(),
      values: Iterable<T & WithEquality> = this.hamt.values()
    for (const value of values) {
      const target = predicate(value) ? r1 : r2
      target.set(value, value)
    }
    return [new HashSet<T>(r1), new HashSet<T>(r2)]
  }

  /**
   * Reduces the collection to a single value by repeatedly
   * calling the combine function.
   * No starting value. The order in which the elements are
   * passed to the combining function is undetermined.
   */
  reduce(combine: (v1: T, v2: T) => T): Option<T> {
    return SeqHelpers.reduce(this, combine)
  }

  /**
   * Compare values in the collection and return the smallest element.
   * Returns Option.none if the collection is empty.
   *
   * also see [[HashSet.minOn]]
   */
  minBy(compare: (v1: T, v2: T) => Ordering): Option<T> {
    return SeqHelpers.minBy(this, compare)
  }

  /**
   * Call the function you give for each value in the collection
   * and return the element for which the result was the smallest.
   * Returns Option.none if the collection is empty.
   *
   * also see [[HashSet.minBy]]
   */
  minOn(getOrderable: ToOrderable<T>): Option<T> {
    return SeqHelpers.minOn(this, getOrderable)
  }

  /**
   * Compare values in the collection and return the largest element.
   * Returns Option.none if the collection is empty.
   *
   * also see [[HashSet.maxOn]]
   */
  maxBy(compare: (v1: T, v2: T) => Ordering): Option<T> {
    return SeqHelpers.maxBy(this, compare)
  }

  /**
   * Call the function you give for each value in the collection
   * and return the element for which the result was the largest.
   * Returns Option.none if the collection is empty.
   *
   * also see [[HashSet.maxBy]]
   */
  maxOn(getOrderable: ToOrderable<T>): Option<T> {
    return SeqHelpers.maxOn(this, getOrderable)
  }
  // jscpd:ignore-end

  /**
   * Call the function you give for each element in the collection
   * and sum all the numbers, return that sum.
   * Will return 0 if the collection is empty.
   *
   *     HashSet.of(1,2,3).sumOn(x=>x)
   *     => 6
   */
  sumOn(getNumber: (v: T) => number): number {
    return SeqHelpers.sumOn(this, getNumber)
  }

  /**
   * Transform this value to another value type.
   * Enables fluent-style programming by chaining calls.
   */
  transform<U>(converter: (x: HashSet<T>) => U): U {
    return converter(this)
  }

  /**
   * Convert to an ES6 Set.
   * You must provide a function to convert the
   * key to a string, number or boolean, because
   * with other types equality is not correctly
   * managed by JS.
   * https://stackoverflow.com/questions/29759480/how-to-customize-object-equality-for-javascript-set
   * https://esdiscuss.org/topic/maps-with-object-keys
   *
   *     HashSet.of("a", "b").toJsSet(x=>x);
   *     => new Set(["a", "b"])
   */
  toJsSet(keyConvert: (k: T) => string): Set<string>
  toJsSet(keyConvert: (k: T) => number): Set<number>
  toJsSet(keyConvert: (k: T) => boolean): Set<boolean>
  toJsSet<K extends string | number | boolean>(
    keyConvert: (k: T) => K
  ): Set<K> {
    return this.foldLeft(new Set<K>(), (sofar, cur) =>
      sofar.add(keyConvert(cur))
    )
  }

  /**
   * Two objects are equal if they represent the same value,
   * regardless of whether they are the same object physically
   * in memory.
   */
  // raw-null-guard: an absent element reads as undefined
  // any-boundary: the shared empty instance serves every element type
  equals(other: HashSet<T>): boolean {
    if (<any>other === this) {
      return true
    }
    const sz = this.hamt.size
    if (other === <EmptyHashSet<T>>emptyHashSet && sz === 0) {
      // we could get that i'm not the empty map
      // but my size is zero, after some filtering and such.
      return true
    }
    if (!other || !other.hamt) {
      return false
    }
    if (sz !== other.hamt.size) {
      return false
    }
    contractTrueEquality("HashSet.equals", this, other)
    const keys: Array<T & WithEquality> = Array.from<T & WithEquality>(
      this.hamt.keys()
    )
    for (const k of keys) {
      const hisVal: (T & WithEquality) | null | undefined = other.hamt.get(k)
      if (hisVal === undefined) {
        return false
      }
    }
    return true
  }

  /**
   * Get a number for that object. Two different values
   * may get the same number, but one value must always get
   * the same number. The formula can impact performance.
   */
  hashCode(): number {
    return this.hamt.fold(
      (acc: number, value: T & WithEquality, key: T & WithEquality) =>
        acc + getHashCode(key),
      0
    )
  }

  /**
   * Get a human-friendly string representation of that value.
   *
   * Also see [[HashSet.mkString]]
   */
  toString(): string {
    return (
      "HashSet(" +
      this.hamt
        .fold((acc: string[], value: T, key: T) => {
          acc.push(toStringHelper(key))
          return acc
        }, [])
        .join(", ") +
      ")"
    )
  }

  /** The representation Node's `util.inspect` prints. */
  [inspect](): string {
    return this.toString()
  }

  /**
   * Joins elements of the collection by a separator.
   * Example:
   *
   *     HashSet.of(1,2,3).mkString(", ")
   *     => "1, 2, 3"
   *
   * (of course, order is not guaranteed)
   */
  mkString(separator: string): string {
    return this.hamt
      .fold((acc: string[], value: T, key: T) => {
        acc.push(toStringHelper(key, { quoteStrings: false }))
        return acc
      }, [])
      .join(separator)
  }
}

/** A set updated in place, used while a set is being built. */
export class MutableHashSet<T> extends HashSet<T> {
  /**
   * Creates the instance; callers use the static factories.
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  protected constructor(h: any = hamt.create()) {
    super(h)
  }

  /**
   * The empty hashset.
   * @param T the item type
   */
  static new<T>(): HashSet<T> {
    return new MutableHashSet<T>()
  }

  /**
   * Build a hashset from any iterable, which means also
   * an array for instance.
   * @param T the item type
   */
  static ofIterable<T>(elts: Iterable<T & WithEquality>): HashSet<T> {
    return new MutableHashSet<T>().addAll(elts)
  }

  /**
   * Build a hashset from a series of items (any number, as parameters)
   * @param T the item type
   */
  static of<T>(...arr: Array<T & WithEquality>): HashSet<T> {
    return MutableHashSet.ofIterable(arr)
  }

  /**
   * @inheritDoc
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  protected addAllArray(elts: Array<T & WithEquality>): HashSet<T> {
    this.hamt = this.hamt.mutate(addArrayToTrie(elts))
    return this
  }

  /**
   * @inheritDoc
   */
  add(elt: T & WithEquality): HashSet<T> {
    this.hamt = this.hamt.set(elt, elt)
    return this
  }

  /**
   * @inheritDoc
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  addAll(elts: Iterable<T & WithEquality>): HashSet<T> {
    if (Array.isArray(elts)) {
      return this.addAllArray(elts)
    }

    this.hamt = this.hamt.mutate(addIterableToTrie(elts))
    return this
  }

  /**
   * @inheritDoc
   */
  remove(elt: T & WithEquality): HashSet<T> {
    this.hamt = this.hamt.remove(elt)
    return this
  }

  /**
   * @inheritDoc
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  removeAll(elts: Iterable<T & WithEquality>): HashSet<T> {
    this.hamt = this.hamt.fold(
      (acc: any, v: T & WithEquality, k: T & WithEquality) =>
        HashSet.ofIterable<T & WithEquality>(elts).contains(k)
          ? acc
          : acc.set(k, k),
      hamt.empty
    )

    return this
  }
}

// we need to override the empty hashmap
// because i don't know how to get the hash & keyset
// functions for the keys without a key value to get
// the functions from
/** The set without elements; there is one shared instance. */
class EmptyHashSet<T> extends HashSet<T> {
  /**
   * Creates the shared empty instance.
   *
   * @param add the add
   */
  constructor() {
    super({}) // we must override all the functions
  }

  /** A set with the element added; for the empty collection this is trivial. */
  add(elt: T & WithEquality): HashSet<T> {
    contractTrueEquality("Error building a HashSet", elt)
    if (!elt) {
      // special case if we get null for the first element...
      // less optimized variant because we don't know
      // if we should use '===' or 'equals'
      return new HashSet<T>(
        hamt
          .create({
            hash: (v: T & HasEquals) => getHashCode(v),
            keyEq: (a: T & HasEquals, b: T & HasEquals) => areEqual(a, b)
          })
          .set(elt, elt)
      )
    }
    // if the element is not null, save a if later by finding
    // out right now whether we should call equals or ===
    if (hasEquals(elt)) {
      return new HashSet<T>(
        hamt
          .create({
            hash: (v: T & HasEquals) => v.hashCode(),
            keyEq: (a: T & HasEquals, b: T & HasEquals) => a.equals(b)
          })
          .set(elt, elt)
      )
    }
    return new HashSet<T>(hamt.create().set(elt, elt))
  }

  /** A set with all the elements added; for the empty collection this is trivial. */
  addAll(elts: Iterable<T & WithEquality>): HashSet<T> {
    const it = elts[Symbol.iterator](),
      curItem = it.next()
    if (curItem.done) {
      return <EmptyHashSet<T>>emptyHashSet
    }
    return this.add(curItem.value).addAll({ [Symbol.iterator]: () => it })
  }

  /** Tells whether the collection holds the element; for the empty collection this is trivial. */
  contains(_elt: T & WithEquality): boolean {
    return false
  }

  /** Transforms every element with the function; for the empty collection this is trivial. */
  map<U>(_mapper: (v: T) => U & WithEquality): HashSet<U> {
    return <EmptyHashSet<U>>emptyHashSet
  }

  /** Transforms every element with the function and keeps the values it returns; for the empty collection this is trivial. */
  mapOption<U>(_mapper: (v: T) => Option<U & WithEquality>): HashSet<U> {
    return <EmptyHashSet<U>>emptyHashSet
  }

  /** Calls the function for every element, then returns the collection; for the empty collection this is trivial. */
  forEach(_fun: (x: T) => void): HashSet<T> {
    return this
  }

  /** Keeps the elements which satisfy the predicate; for the empty collection this is trivial. */
  filter<U extends T>(fn: (v: T) => v is U): HashSet<U>
  filter(predicate: (v: T) => boolean): HashSet<T>
  filter(_predicate: (v: T) => boolean): HashSet<T> {
    return this
  }

  /** An element which satisfies the predicate, if any; for the empty collection this is trivial. */
  findAny(_predicate: (v: T) => boolean): Option<T> {
    return Option.none()
  }

  /** Folds the elements into one value, starting from `zero`; for the empty collection this is trivial. */
  foldLeft<U>(zero: U, _fn: (soFar: U, cur: T) => U): U {
    return zero
  }

  /** The elements as an array; for the empty collection this is trivial. */
  toArray(_sort?: SortOnSpec<T> | SortBySpec<T>): Array<T & WithEquality> {
    return []
  }

  /** The elements as a `Vector`; for the empty collection this is trivial. */
  toVector(): Vector<T & WithEquality> {
    return Vector.empty<T & WithEquality>()
  }

  /** The elements as a `LinkedList`; for the empty collection this is trivial. */
  toLinkedList(): LinkedList<T & WithEquality> {
    return LinkedList.empty<T & WithEquality>()
  }

  /** An iterator over the elements; for the empty collection this is trivial. */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  [Symbol.iterator](): Iterator<T> {
    return { next: () => ({ done: true, value: <any>undefined }) }
  }

  /** The number of elements; for the empty collection this is trivial. */
  length(): number {
    return 0
  }

  /** Tells whether there are no elements; for the empty collection this is trivial. */
  isEmpty(): boolean {
    return true
  }

  /** The elements which are not in the other set; for the empty collection this is trivial. */
  diff(_elts: ISet<T & WithEquality>): HashSet<T> {
    return this
  }

  /** The elements which are in both sets; for the empty collection this is trivial. */
  intersect(_other: ISet<T & WithEquality>): HashSet<T> {
    return this
  }

  /** Tells whether at least one element satisfies the predicate; for the empty collection this is trivial. */
  anyMatch(_predicate: (v: T) => boolean): boolean {
    return false
  }

  /** Groups the elements by the result of the classifier; for the empty collection this is trivial. */
  groupBy<C>(_classifier: (v: T) => C & WithEquality): HashMap<C, HashSet<T>> {
    return HashMap.empty()
  }

  /** Tells whether every element satisfies the predicate; for the empty collection this is trivial. */
  allMatch(_predicate: (v: T) => boolean): boolean {
    return true
  }

  /** Splits the elements in the ones which satisfy the predicate and the rest; for the empty collection this is trivial. */
  // type-refinement: the second part of a partition by a type guard is, by definition, what the guard excludes
  partition<U extends T>(
    predicate: (v: T) => v is U
  ): [HashSet<U>, HashSet<Exclude<T, U>>]
  partition(predicate: (x: T) => boolean): [HashSet<T>, HashSet<T>]
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  partition<U extends T>(
    _predicate: (v: T) => boolean
  ): [HashSet<U>, HashSet<any>] {
    return [<any>this, <any>this]
  }

  /** A copy without the given element or key; for the empty collection this is trivial. */
  remove(_elt: T & WithEquality): HashSet<T> {
    return this
  }

  /** Tells whether the other value represents the same value; for the empty collection this is trivial. */
  // any-boundary: the shared empty instance serves every element type
  equals(other: HashSet<T>): boolean {
    return SeqHelpers.equalsEmpty(
      other,
      !!other && !!other.length,
      emptyHashSet
    )
  }

  /** A number for the value; equal values give the same number; for the empty collection this is trivial. */
  hashCode(): number {
    return 0
  }

  /** A readable representation of the value; for the empty collection this is trivial. */
  toString(): string {
    return "HashSet()"
  }

  /** Joins the elements into a string with the separator; for the empty collection this is trivial. */
  mkString(_separator: string): string {
    return ""
  }
}

/**
 * The update which adds the elements of an array to the trie being mutated;
 * the equality of the first one is checked.
 */
// any-boundary: the trie being mutated and the elements are of any type
function addArrayToTrie(elts: Array<any>): (h: any) => void {
  return h => {
    if (elts.length > 0) {
      contractTrueEquality("Error building a HashSet", elts[0])
    }
    for (const val of elts) {
      h.set(val, val)
    }
  }
}

/**
 * The update which adds the elements of an iterable to the trie being mutated;
 * the equality of the first one is checked.
 */
// any-boundary: the trie being mutated and the elements are of any type
function addIterableToTrie(elts: Iterable<any>): (h: any) => void {
  return h => {
    const iterator = elts[Symbol.iterator]()
    let curItem = iterator.next()
    if (!curItem.done && curItem.value) {
      contractTrueEquality("Error building a HashSet", curItem.value)
    }
    while (!curItem.done) {
      h.set(curItem.value, curItem.value)
      curItem = iterator.next()
    }
  }
}

/** The one empty set. */
// any-boundary: the shared empty instance serves every element type
const emptyHashSet = new EmptyHashSet<any>()

/** Alias of `HashSet.of`. */
export const hashSetOf = HashSet.of
/** Alias of `HashSet.ofIterable`. */
export const hashSetOfIterable = HashSet.ofIterable
