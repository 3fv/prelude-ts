import { IMap } from "./IMap.js"
import {
  areEqual,
  getHashCode,
  hasEquals,
  HasEquals,
  WithEquality
} from "./comparison.js"
import * as SeqHelpers from "./seqHelpers.js"
import { contractTrueEquality } from "./contract.js"
import { none, None, Option } from "./Option.js"
import { HashSet } from "./HashSet.js"
import { Vector } from "./Vector.js"
import { LinkedList } from "./LinkedList.js"
import { inspect } from "./Value.js"
import { ToString } from "./ToString.js"
import { toStringHelper } from "./toStringUtils.js"
import hamt from "./internal/hamt-plus/hamt.js"
// const hamt: any = require("hamt_plus") as any

// HashMap could extend Collection, conceptually. But I'm
// not super happy of having the callbacks get a pair, for instance
// 'HashMap.filter' takes two parameters in the current HashMap;
// if HashMap did implement Collection, it would have to take a k,v
// pair. There's also another trick with 'contains'. The Collection signature
// says T&WithEquality, but here we get [K&WithEquality,V&WithEquality],
// but arrays don't have equality so that doesn't type-check :-(

/**
 * A dictionary, mapping keys to values.
 * @template K the key type
 * @template V the value type
 */
export class HashMap<K extends ToString, V> implements IMap<K, V> {
  /**
   * @hidden
   * @param hamt the persistent hash trie holding the entries
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  protected constructor(private hamt: any) {}

  /**
   * The empty map.
   * @template K the key type
   * @template V the value type
   */
  static empty<K, V>(): HashMap<K, V> {
    return <EmptyHashMap<K, V>>emptyHashMap
  }

  /**
   * Build a HashMap from key-value pairs.
   *
   *     HashMap.of([1,"a"],[2,"b"])
   *
   */
  static of<K, V>(...entries: Array<[K & WithEquality, V]>): HashMap<K, V> {
    return HashMap.ofIterable<K, V>(entries)
  }

  /**
   * Build a HashMap from an iterable containing key-value pairs.
   *
   *    HashMap.ofIterable(Vector.of<[number,string]>([1,"a"],[2,"b"]));
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  static ofIterable<K, V>(
    entries: Iterable<[K & WithEquality, V]>
  ): HashMap<K, V> {
    // remember we must set up the hamt with the custom equality
    const iterator = entries[Symbol.iterator]()
    let curItem = iterator.next()
    if (curItem.done) {
      return new EmptyHashMap<K, V>()
    }
    // emptyhashmap.put sets up the custom equality+hashcode
    const startH = new EmptyHashMap<K, V>().put(
      curItem.value[0],
      curItem.value[1]
    ).hamt
    curItem = iterator.next()
    return new HashMap<K, V>(
      startH.mutate((h: any) => {
        while (!curItem.done) {
          h.set(curItem.value[0], curItem.value[1])
          curItem = iterator.next()
        }
      })
    )
  }

  /**
   * Build a HashMap from a javascript object literal representing
   * a dictionary. Note that the key type must always be string,
   * as that's the way it works in javascript.
   * Also note that entries with undefined values will be stripped
   * from the map.
   *
   *     HashMap.ofObjectDictionary<number>({a:1,b:2})
   *     => HashMap.of(["a",1],["b",2])
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  static ofObjectDictionary<V>(
    object: Record<string, V | undefined>
  ): HashMap<string, V> {
    // no need to bother with the proper equals & hashcode
    // as I know the key type supports ===
    const h: any = hamt.create().beginMutation()
    for (const property in object) {
      // the reason we strip entries with undefined values on
      // import from object dictionaries are: sanity, and also
      // partial object definitions like {[TKey in MyEnum]?:number}
      // where typescript sees the value type as 'number|undefined'
      // (there is a test covering that)
      // raw-null-guard: only undefined entries are stripped, a null value is kept
      if (
        Object.prototype.hasOwnProperty.call(object, property) &&
        object[property] !== undefined
      ) {
        h.set(property, object[property])
      }
    }
    return new HashMap<string, V>(h.endMutation())
  }

  /**
   * Curried predicate to find out whether the HashMap is empty.
   *
   *     Vector.of(HashMap.of([1,2]), HashMap.empty<number,number>())
   *         .filter(HashMap.isEmpty)
   *     => Vector.of(HashMap.empty<number,number>())
   */
  static isEmpty<K, V>(v: HashMap<K, V>): boolean {
    return v.isEmpty()
  }

  /**
   * Curried predicate to find out whether the HashMap is empty.
   *
   *     Vector.of(HashMap.of([1,2]), HashMap.empty<number,number>())
   *         .filter(HashMap.isNotEmpty)
   *     => Vector.of(HashMap.of([1,2]))
   */
  static isNotEmpty<K, V>(v: HashMap<K, V>): boolean {
    return !v.isEmpty()
  }

  /**
   * Get the value for the key you give, if the key is present.
   */
  get(k: K & WithEquality): Option<V> {
    return Option.of<V>(this.hamt.get(k))
  }

  /**
   * Get map entries.
   *
   * @returns {Iterator<[K, V]>}
   */
  entries(): Iterator<[K, V]> {
    return this.hamt.entries()
  }

  /**
   * Implementation of the Iterator interface.
   */
  [Symbol.iterator](): Iterator<[K, V]> {
    return this.entries()
  }

  /**
   * @hidden
   */
  hasTrueEquality(): boolean {
    // for true equality, need both key & value to have true
    // equality. but i can't check when they're in an array,
    // as array doesn't have true equality => extract them
    // and check them separately.
    return (
      Option.of(this.hamt.entries().next().value)
        .map(x => x[0])
        .hasTrueEquality() &&
      Option.of(this.hamt.entries().next().value)
        .map(x => x[1])
        .hasTrueEquality()
    )
  }

  /**
   * Add a new entry in the map. If there was entry with the same
   * key, it will be overwritten.
   * @param k the key
   * @param v the value
   */
  put(k: K & WithEquality, v: V): HashMap<K, V> {
    return new HashMap<K, V>(this.hamt.set(k, v))
  }

  /**
   * Return a new map with the key you give removed.
   */
  remove(k: K & WithEquality): HashMap<K, V> {
    return new HashMap<K, V>(this.hamt.remove(k))
  }

  /**
   * Add a new entry in the map; in case there was already an
   * entry with the same key, the merge function will be invoked
   * with the old and the new value to produce the value to take
   * into account.
   *
   * It is guaranteed that the merge function first parameter
   * will be the entry from this map, and the second parameter
   * from the map you give.
   * @param k the key
   * @param v the value
   * @param merge a function to merge old and new values in case of conflict.
   */
  // raw-null-guard: the update function receives undefined for an absent key, while null is a stored value
  putWithMerge(
    k: K & WithEquality,
    v: V,
    merge: (v1: V, v2: V) => V
  ): HashMap<K, V> {
    return new HashMap<K, V>(
      this.hamt.modify(k, (curV?: V) => {
        if (curV === undefined) {
          return v
        }
        return merge(curV, v)
      })
    )
  }

  /**
   * number of items in the map
   */
  length(): number {
    return this.hamt.size
  }

  /**
   * If the collection contains a single element,
   * return Some of its value, otherwise return None.
   */
  single(): Option<[K, V]> {
    return SeqHelpers.singleOf(this.hamt.size, () => this.hamt.entries())
  }

  /**
   * true if the map is empty, false otherwise.
   */
  isEmpty(): boolean {
    return this.hamt.size === 0
  }

  /**
   * Get a Set containing all the keys in the map
   */
  keySet(): HashSet<K> {
    return HashSet.ofIterable<K>(this.hamt.keys())
  }

  /**
   * Get an iterable containing all the values in the map
   * (can't return a set as we don't constrain map values
   * to have equality in the generics type)
   */
  valueIterable(): Iterable<V> {
    const hamt = this.hamt
    return {
      [Symbol.iterator]() {
        return hamt.values()
      }
    }
  }

  /**
   * Create a new map combining the entries of this map, and
   * the other map you give. In case an entry from this map
   * and the other map have the same key, the merge function
   * will be invoked to get a combined value.
   *
   * It is guaranteed that the merge function first parameter
   * will be the entry from this map, and the second parameter
   * from the map you give.
   * @param other another map to merge with this one
   * @param merge a merge function to combine two values
   *        in case two entries share the same key.
   */
  mergeWith(
    elts: Iterable<[K & WithEquality, V]>,
    merge: (v1: V, v2: V) => V
  ): HashMap<K, V> {
    return Vector.ofIterable(elts).foldLeft<HashMap<K, V>>(
      this,
      (map, [key, value]) => map.putWithMerge(key, value, merge)
    )
  }

  /**
   * Return a new map where each entry was transformed
   * by the mapper function you give. You return key,value
   * as pairs.
   */
  map<K2, V2>(
    fn: (k: K & WithEquality, v: V) => [K2 & WithEquality, V2]
  ): HashMap<K2, V2> {
    return this.hamt.fold(
      (acc: HashMap<K2, V2>, value: V, key: K & WithEquality) => {
        const [newk, newv] = fn(key, value)
        return acc.put(newk, newv)
      },
      HashMap.empty()
    )
  }

  /**
   * Return a new map where keys are the same as in this one,
   * but values are transformed
   * by the mapper function you give. You return key,value
   * as pairs.
   */
  mapValues<V2>(fn: (v: V) => V2): HashMap<K, V2> {
    return this.hamt.fold(
      (acc: HashMap<K, V2>, value: V, key: K & WithEquality) =>
        acc.put(key, fn(value)),
      HashMap.empty()
    )
  }

  /**
   * Call a function for element in the collection.
   */
  forEach(fun: (x: [K, V]) => void): HashMap<K, V> {
    for (const entry of this.hamt.entries()) {
      fun(entry)
    }
    return this
  }

  /**
   * Calls the function you give for each item in the map,
   * your function returns a map, all the maps are
   * merged.
   */
  flatMap<K2, V2>(
    fn: (k: K, v: V) => Iterable<[K2 & WithEquality, V2]>
  ): HashMap<K2, V2> {
    return this.foldLeft(HashMap.empty<K2, V2>(), (soFar, cur) =>
      soFar.mergeWith(fn(cur[0], cur[1]), (a, b) => b)
    )
  }

  /**
   * Returns true if the predicate returns true for all the
   * elements in the collection.
   */
  allMatch(predicate: (k: K, v: V) => boolean): boolean {
    for (const [key, value] of this.hamt.entries()) {
      if (!predicate(key, value)) {
        return false
      }
    }
    return true
  }

  /**
   * Returns true if there the predicate returns true for any
   * element in the collection.
   */
  anyMatch(predicate: (k: K, v: V) => boolean): boolean {
    for (const [key, value] of this.hamt.entries()) {
      if (predicate(key, value)) {
        return true
      }
    }
    return false
  }

  /**
   * Returns true if the item is in the collection,
   * false otherwise.
   */
  contains(val: [K & WithEquality, V & WithEquality]): boolean {
    return areEqual(this.hamt.get(val[0]), val[1])
  }

  /**
   * Returns true if there is item with that key in the collection,
   * false otherwise.
   *
   *     HashMap.of<number,string>([1,"a"],[2,"b"]).containsKey(1);
   *     => true
   *
   *     HashMap.of<number,string>([1,"a"],[2,"b"]).containsKey(3);
   *     => false
   */
  containsKey(key: K & WithEquality): boolean {
    return this.hamt.has(key)
  }

  /**
   * Call a predicate for each element in the collection,
   * build a new collection holding only the elements
   * for which the predicate returned true.
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  filter(predicate: (k: K, v: V) => boolean): HashMap<K, V> {
    return new HashMap<K, V>(
      this.hamt.emptyLike().mutate((h: any) => {
        for (const [key, value] of this.hamt.entries()) {
          if (predicate(key, value)) {
            h.set(key, value)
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
   *     HashMap.of<number,string>([1,'a'],[2,'b'],[3,'c'])
   *         .findAny((k,v) => k>=2 && v === "c")
   *     => Option.of([3,'c'])
   *
   *     HashMap.of<number,string>([1,'a'],[2,'b'],[3,'c'])
   *         .findAny((k,v) => k>=3 && v === "b")
   *     => Option.none<[number,string]>()
   */
  findAny(predicate: (k: K, v: V) => boolean): Option<[K, V]> {
    for (const entry of this.hamt.entries()) {
      if (predicate(entry[0], entry[1])) {
        return Option.of(entry)
      }
    }
    return Option.none<[K, V]>()
  }

  /**
   * Call a predicate for each key in the collection,
   * build a new collection holding only the elements
   * for which the predicate returned true.
   *
   *     HashMap.of<number,string>([1,"a"],[2,"b"]).filterKeys(k=>k%2===0)
   *     => HashMap.of<number,string>([2,"b"])
   */
  filterKeys<U extends K>(fn: (v: K) => v is U): HashMap<U, V>
  filterKeys(predicate: (k: K) => boolean): HashMap<K, V>
  filterKeys(predicate: (k: K) => boolean): HashMap<K, V> {
    return this.filter((k, _v) => predicate(k))
  }

  /**
   * Call a predicate for each value in the collection,
   * build a new collection holding only the elements
   * for which the predicate returned true.
   *
   *     HashMap.of<number,string>([1,"a"],[2,"ab"]).filterValues(v=>v.length>1)
   *     => HashMap.of<number,string>([2,"ab"])
   */
  filterValues<U extends V>(fn: (v: V) => v is U): HashMap<K, U>
  filterValues(predicate: (k: V) => boolean): HashMap<K, V>
  filterValues(predicate: (k: V) => boolean): HashMap<K, V> {
    return this.filter((k, v) => predicate(v))
  }

  /**
   * Reduces the collection to a single value using the
   * associative binary function you give. Since the function
   * is associative, order of application doesn't matter.
   *
   * Example:
   *
   *     HashMap.of<number,string>([1,"a"],[2,"b"],[3,"c"])
   *      .fold([0,""], ([a,b],[c,d])=>[a+c, b>d?b:d])
   *     => [6,"c"]
   */
  fold(zero: [K, V], fn: (v1: [K, V], v2: [K, V]) => [K, V]): [K, V] {
    return this.foldLeft(zero, fn)
  }

  /**
   * Reduces the collection to a single value.
   * Left-associative.
   * No guarantees for the order of items in a hashset!
   *
   * Example:
   *
   *     HashMap.of([1,"a"], [2,"bb"], [3,"ccc"])
   *     .foldLeft(0, (soFar,[item,val])=>soFar+val.length);
   *     => 6
   *
   * @param zero The initial value
   * @param fn A function taking the previous value and
   *           the current collection item, and returning
   *           an updated value.
   */
  foldLeft<U>(zero: U, fn: (soFar: U, cur: [K, V]) => U): U {
    return this.hamt.fold(
      (acc: U, v: V, k: K & WithEquality) => fn(acc, [k, v]),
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
   *     HashMap.of([1,"a"], [2,"bb"], [3,"ccc"])
   *     .foldRight(0, ([item,value],soFar)=>soFar+value.length);
   *     => 6
   *
   * @param zero The initial value
   * @param fn A function taking the current collection item and
   *           the previous value , and returning
   *           an updated value.
   */
  foldRight<U>(zero: U, fn: (cur: [K, V], soFar: U) => U): U {
    return this.foldLeft(zero, (cur, soFar) => fn(soFar, cur))
  }

  /**
   * Reduces the collection to a single value by repeatedly
   * calling the combine function.
   * No starting value. The order in which the elements are
   * passed to the combining function is undetermined.
   */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  reduce(combine: (v1: [K, V], v2: [K, V]) => [K, V]): Option<[K, V]> {
    // not really glorious with any...
    return <Option<[K, V]>>SeqHelpers.reduce<any>(<any>this, combine)
  }

  /**
   * Convert to array.
   */
  toArray(): Array<[K, V]> {
    return this.hamt.fold((acc: [[K, V]], value: V, key: K & WithEquality) => {
      acc.push([key, value])
      return acc
    }, [])
  }

  /**
   * Convert this map to a vector of key,value pairs.
   * Note that Map is already an iterable of key,value pairs!
   */
  toVector(): Vector<[K, V]> {
    return this.hamt.fold(
      (acc: Vector<[K, V]>, value: V, key: K & WithEquality) =>
        acc.append([key, value]),
      Vector.empty()
    )
  }

  /**
   * Convert this map to a list of key,value pairs.
   * Note that Map is already an iterable of key,value pairs!
   */
  toLinkedList(): LinkedList<[K, V]> {
    return LinkedList.ofIterable(this)
  }

  /**
   * Convert to a javascript object dictionary
   * You must provide a function to convert the
   * key to a string.
   *
   *     HashMap.of<string,number>(["a",1],["b",2])
   *         .toObjectDictionary(x=>x);
   *     => {a:1,b:2}
   */
  toObjectDictionary(
    keyConvert: (k: K) => string = k => k.toString()
  ): Record<string, V> {
    return this.foldLeft<Record<string, V>>({}, (soFar, cur) => {
      soFar[keyConvert(cur[0])] = cur[1]
      return soFar
    })
  }

  /**
   * Convert to an ES6 Map.
   * You must provide a function to convert the
   * key to a string, number or boolean, because
   * with other types equality is not correctly
   * managed by JS.
   * https://stackoverflow.com/questions/29759480/how-to-customize-object-equality-for-javascript-set
   * https://esdiscuss.org/topic/maps-with-object-keys
   *
   *     HashMap.of<string,number>(["a",1],["b",2])
   *         .toJsMap(x=>x);
   *     => new Map([["a",1], ["b",2]])
   */
  toJsMap(keyConvert: (k: K) => string): Map<string, V>
  toJsMap(keyConvert: (k: K) => number): Map<number, V>
  toJsMap(keyConvert: (k: K) => boolean): Map<boolean, V>
  toJsMap<K2 extends number | string | boolean>(
    keyConvert: (k: K) => K2
  ): Map<K2, V> {
    return this.foldLeft(new Map<K2, V>(), (soFar, cur) =>
      soFar.set(keyConvert(cur[0]), cur[1])
    )
  }

  /**
   * Transform this value to another value type.
   * Enables fluent-style programming by chaining calls.
   */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  transform<U>(converter: (x: HashMap<K, V>) => U): U {
    return converter(this)
  }

  /**
   * Two objects are equal if they represent the same value,
   * regardless of whether they are the same object physically
   * in memory.
   */
  // raw-null-guard: undefined is a real value of a map, equal only to undefined, and null is a different value
  // any-boundary: the shared empty instance serves every element type
  equals(other: IMap<K & WithEquality, V & WithEquality>): boolean {
    if (<any>other === this) {
      return true
    }
    if (!other || !other.valueIterable) {
      return false
    }
    contractTrueEquality("HashMap.equals", this, other)
    const sz = this.hamt.size
    if (other.length() === 0 && sz === 0) {
      // we could get that i'm not the empty map
      // but my size is zero, after some filtering and such.
      return true
    }
    if (sz !== other.length()) {
      return false
    }
    const keys: Array<K & WithEquality> = Array.from<K & WithEquality>(
      this.hamt.keys()
    )
    for (const k of keys) {
      const myVal: V | null | undefined = this.hamt.get(k),
        hisVal: V | null | undefined = other.get(k).getOrUndefined()
      if (!other.containsKey(k)) {
        return false
      }
      // undefined is a real value: equal only to undefined
      const valuesEqual =
        myVal === undefined || hisVal === undefined
          ? myVal === hisVal
          : areEqual(myVal, hisVal)
      if (!valuesEqual) {
        return false
      }
    }
    return true
  }
  // jscpd:ignore-end

  /**
   * Get a number for that object. Two different values
   * may get the same number, but one value must always get
   * the same number. The formula can impact performance.
   */
  hashCode(): number {
    return this.hamt.fold(
      (acc: number, value: V, key: K & WithEquality) =>
        acc + getHashCode(key) + getHashCode(value),
      0
    )
  }

  /*
   * Get a human-friendly string representation of that value.
   */
  /** A readable representation of the value. */
  toString(): string {
    return (
      "HashMap(" +
      this.hamt
        .fold((acc: string[], value: V, key: K) => {
          acc.push(
            toStringHelper(key, { quoteStrings: false }) +
              ": " +
              toStringHelper(value)
          )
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
}

// we need to override the empty hashmap
// because i don't know how to get the hash & keyset
// functions for the keys without a key value to get
// the functions from
/** The map without entries; there is one shared instance. */
class EmptyHashMap<K, V> extends HashMap<K, V> {
  /**
   * Creates the shared empty instance.
   *
   * @param get the get
   */
  constructor() {
    super({}) // we must override all the functions
  }

  /** The value for the key, as an `Option`; for the empty collection this is trivial. */
  get(_k: K & WithEquality): Option<V> {
    return <None<V>>none
  }

  /** An iterator over the elements; for the empty collection this is trivial. */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  [Symbol.iterator](): Iterator<[K, V]> {
    return { next: () => ({ done: true, value: <any>undefined }) }
  }

  /** A map with the entry added; a previous value of the key is replaced; for the empty collection this is trivial. */
  put(k: K & WithEquality, v: V): HashMap<K, V> {
    contractTrueEquality("Error building a HashMap", k)
    if (hasEquals(k)) {
      return new HashMap<K, V>(
        hamt
          .create({
            hash: (v: K & HasEquals) => v.hashCode(),
            keyEq: (a: K & HasEquals, b: K & HasEquals) => a.equals(b)
          })
          .set(k, v)
      )
    }
    return new HashMap<K, V>(hamt.create().set(k, v))
  }

  /** A copy without the given element or key; for the empty collection this is trivial. */
  remove(_k: K & WithEquality): HashMap<K, V> {
    return this
  }

  /** Tells whether the held value has semantic equality (`equals` and `hashCode`) or is a primitive; for the empty collection this is trivial. */
  hasTrueEquality(): boolean {
    return true
  }

  /** Adds the entry; when the key exists, the merge function combines the old and the new value; for the empty collection this is trivial. */
  putWithMerge(
    k: K & WithEquality,
    v: V,
    _merge: (v1: V, v2: V) => V
  ): HashMap<K, V> {
    return this.put(k, v)
  }

  /** The number of elements; for the empty collection this is trivial. */
  length(): number {
    return 0
  }

  /**
   * If the collection contains a single element,
   * return Some of its value, otherwise return None.
   */
  single(): Option<[K, V]> {
    return Option.none<[K, V]>()
  }

  /** Tells whether there are no elements; for the empty collection this is trivial. */
  isEmpty(): boolean {
    return true
  }

  /** The keys of the map, as a set; for the empty collection this is trivial. */
  keySet(): HashSet<K> {
    return HashSet.empty<K>()
  }

  /** The values of the map; for the empty collection this is trivial. */
  // any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
  valueIterable(): Iterable<V> {
    return []
  }

  /** Merges another map into this one; the merge function combines the values of a shared key; for the empty collection this is trivial. */
  mergeWith(
    other: Iterable<[K & WithEquality, V]>,
    _merge: (v1: V, v2: V) => V
  ): HashMap<K, V> {
    return HashMap.ofIterable(other)
  }

  /** Transforms every element with the function; for the empty collection this is trivial. */
  map<K2, V2>(
    _fn: (k: K & WithEquality, v: V) => [K2 & WithEquality, V2]
  ): HashMap<K2, V2> {
    return HashMap.empty<K2, V2>()
  }

  /** Transforms every value with the function and keeps the keys; for the empty collection this is trivial. */
  mapValues<V2>(_fn: (v: V) => V2): HashMap<K, V2> {
    return HashMap.empty<K, V2>()
  }

  /** Calls the function for every element, then returns the collection; for the empty collection this is trivial. */
  forEach(_fun: (x: [K, V]) => void): HashMap<K, V> {
    return this
  }

  /** Tells whether every element satisfies the predicate; for the empty collection this is trivial. */
  allMatch(_predicate: (k: K, v: V) => boolean): boolean {
    return true
  }

  /** Tells whether at least one element satisfies the predicate; for the empty collection this is trivial. */
  anyMatch(_predicate: (k: K, v: V) => boolean): boolean {
    return false
  }

  /** Tells whether the collection holds the element; for the empty collection this is trivial. */
  contains(_val: [K & WithEquality, V & WithEquality]): boolean {
    return false
  }

  /** Tells whether the map holds the key; for the empty collection this is trivial. */
  containsKey(_key: K & WithEquality): boolean {
    return false
  }

  /** Keeps the elements which satisfy the predicate; for the empty collection this is trivial. */
  filter(_predicate: (k: K, v: V) => boolean): HashMap<K, V> {
    return this
  }

  /** An element which satisfies the predicate, if any; for the empty collection this is trivial. */
  findAny(_predicate: (k: K, v: V) => boolean): Option<[K, V]> {
    return Option.none<[K, V]>()
  }

  /** Folds the elements into one value, starting from `zero`; for the empty collection this is trivial. */
  foldLeft<U>(zero: U, _fn: (soFar: U, cur: [K, V]) => U): U {
    return zero
  }

  /** The elements as an array; for the empty collection this is trivial. */
  toArray(): Array<[K, V]> {
    return []
  }

  /** The elements as a `Vector`; for the empty collection this is trivial. */
  toVector(): Vector<[K, V]> {
    return Vector.empty<[K, V]>()
  }

  /** The elements as a `LinkedList`; for the empty collection this is trivial. */
  toLinkedList(): LinkedList<[K, V]> {
    return LinkedList.empty<[K, V]>()
  }

  /** Tells whether the other value represents the same value; for the empty collection this is trivial. */
  // jscpd:ignore-start: the methods are parallel in classes which implement the same contract and share no base class; a shared base class would change the public class hierarchy
  // any-boundary: the shared empty instance serves every element type
  equals(other: IMap<K & WithEquality, V & WithEquality>): boolean {
    return SeqHelpers.equalsEmpty(
      other,
      !!other && !!other.valueIterable,
      emptyHashMap
    )
  }

  /** A number for the value; equal values give the same number; for the empty collection this is trivial. */
  hashCode(): number {
    return 0
  }

  /** A readable representation of the value; for the empty collection this is trivial. */
  toString(): string {
    return "HashMap()"
  }
  // jscpd:ignore-end
}

/** The one empty map. */
// any-boundary: elements of any type flow through the collection contract, so a narrower type would reject valid callers
const emptyHashMap = new EmptyHashMap<any, any>()

/** Alias of `HashMap.of`. */
export const hashMapOf = HashMap.of
/** Alias of `HashMap.ofIterable`. */
export const hashMapOfIterable = HashMap.ofIterable
/** Alias of `HashMap.ofObjectDictionary`. */
export const hashMapOfObject = HashMap.ofObjectDictionary
