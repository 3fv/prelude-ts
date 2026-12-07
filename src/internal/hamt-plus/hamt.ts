// internal-directory: the trie is the storage of HashMap and HashSet only, and has no public entry point of its own
/**
 *  @fileOverview Hash Array Mapped Trie.
 *
 *  Code based on: https://github.com/exclipy/pdata
 */

/* Configuration
 ******************************************************************************/
const BucketBits = 5,
  /** The number of children of a trie node. */
  BUCKET_SIZE = Math.pow(2, BucketBits),
  /** Selects the bits of a hash fragment. */
  BucketMask = BUCKET_SIZE - 1,
  /** The size above which an indexed node becomes an array node. */
  MAX_INDEX_NODE = BUCKET_SIZE / 2,
  /** The size below which an array node becomes an indexed node. */
  MIN_ARRAY_NODE = BUCKET_SIZE / 4

/* Types
 ******************************************************************************/
/** Compares two keys. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
type KeyEqFn = (a: any, b: any) => boolean
/** Hashes a key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
type HashFn = (key: any) => number
/** Computes the new value of a key from its current one. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
type UpdateFn = (current?: any) => any
/** The arguments of updating a node for a key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
type ModifyArgs = [
  edit: number,
  keyEq: KeyEqFn,
  shift: number,
  f: UpdateFn,
  h: number,
  k: any,
  size: SizeRef
]
/** A counter shared by an update, adjusted when it adds or removes an entry. */
interface SizeRef {
  /** The number of entries. */
  value: number
}

/** The key equality and hash functions of a map. */
interface HamtConfig {
  /** Compares two keys. */
  keyEq: KeyEqFn
  /** Hashes a key. */
  hash: HashFn
}

/** The state of a traversal: the current value and the rest to visit. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
interface VisitState {
  /** The held value. */
  value: any
  /** The nodes still to visit. */
  rest: any
}

/*
 ******************************************************************************/
/** The marker of a missing value. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
const nothing: any = {},
  /** A function which always returns the given value. */
  constant =
    <T>(x: T) =>
    (): T =>
      x,
  /**
   *  Get 32 bit hash of string.
   *
   *  Based on:
   *  http://stackoverflow.com/questions/7616461/generate-a-hash-from-string-in-javascript-jquery
   */
  hash: HashFn = (str: any): number => {
    const type = typeof str
    if (type === "number") return str as number
    if (type !== "string") str += ""

    let h = 0
    for (let i = 0, len = str.length; i < len; ++i) {
      const c = str.charCodeAt(i)
      h = ((h << 5) - h + c) | 0
    }
    return h
  },
  /* Bit Ops
   ******************************************************************************/
  /**
   *  Hamming weight.
   *
   *  Taken from: http://jsperf.com/hamming-weight
   */
  popcount = (x: number): number => {
    x -= (x >> 1) & 0x55555555
    x = (x & 0x33333333) + ((x >> 2) & 0x33333333)
    x = (x + (x >> 4)) & 0x0f0f0f0f
    x += x >> 8
    x += x >> 16
    return x & 0x7f
  },
  /** The part of a hash used at the given depth. */
  hashFragment = (shift: number, h: number): number =>
    (h >>> shift) & BucketMask,
  /** The bitmap with only the given bit set. */
  toBitmap = (x: number): number => 1 << x,
  /** The index of a bit among the set bits of a bitmap. */
  fromBitmap = (bitmap: number, bit: number): number =>
    popcount(bitmap & (bit - 1)),
  /* Array Ops
   ******************************************************************************/
  /**
   *  Set a value in an array.
   *
   *  @param mutate Should the input array be mutated?
   *  @param at Index to change.
   *  @param v New value
   *  @param arr Array.
   */
  arrayUpdate = <T>(mutate: boolean, at: number, v: T, arr: T[]): T[] => {
    let out = arr
    if (!mutate) {
      const len = arr.length
      out = new Array(len)
      for (let i = 0; i < len; ++i) out[i] = arr[i]
    }
    out[at] = v
    return out
  },
  /**
   *  Remove a value from an array.
   *
   *  @param mutate Should the input array be mutated?
   *  @param at Index to remove.
   *  @param arr Array.
   */
  arraySpliceOut = <T>(mutate: boolean, at: number, arr: T[]): T[] => {
    const newLen = arr.length - 1
    let i = mutate ? at : 0
    let g = i
    const out = mutate ? arr : new Array(newLen)
    while (!mutate && i < at) out[g++] = arr[i++]
    ++i
    while (i <= newLen) out[g++] = arr[i++]
    if (mutate) {
      out.length = newLen
    }
    return out
  },
  /**
   *  Insert a value into an array.
   *
   *  @param mutate Should the input array be mutated?
   *  @param at Index to insert at.
   *  @param v Value to insert.
   *  @param arr Array.
   */
  arraySpliceIn = <T>(mutate: boolean, at: number, v: T, arr: T[]): T[] => {
    const len = arr.length
    if (mutate) {
      let i = len
      while (i >= at) arr[i--] = arr[i]
      arr[at] = v
      return arr
    }
    let i = 0,
      g = 0
    const out: T[] = new Array(len + 1)
    while (i < at) out[g++] = arr[i++]
    out[at] = v
    while (i < len) out[++g] = arr[i++]
    return out
  },
  /* Node Structures
   ******************************************************************************/
  /** The node type of a leaf: one entry. */
  LeafType = 1,
  /** The node type of entries whose keys have the same hash. */
  CollisionType = 2,
  /** The node type of a sparse node addressed through a bitmap. */
  IndexType = 3,
  /** The node type of a dense node addressed directly. */
  ArrayType = 4,
  /**
   *  Empty node.
   */
  empty: any = {
    __hamt_isEmpty: true
  },
  /** Tells whether the node is the empty node. */
  isEmptyNode = (x: any): boolean => x === empty || (x && x.__hamt_isEmpty),
  /**
   *  Leaf holding a value.
   *
   *  @member edit Edit of the node.
   *  @member hash Hash of key.
   *  @member key Key.
   *  @member value Value stored.
   */
  Leaf = (edit: number, hash: number, key: any, value: any): any => ({
    type: LeafType,
    edit: edit,
    hash: hash,
    key: key,
    value: value,
    _modify: Leaf__modify
  }),
  /**
   *  Leaf holding multiple values with the same hash but different keys.
   *
   *  @member edit Edit of the node.
   *  @member hash Hash of key.
   *  @member children Array of collision children node.
   */
  Collision = (edit: number, hash: number, children: any[]): any => ({
    type: CollisionType,
    edit: edit,
    hash: hash,
    children: children,
    _modify: Collision__modify
  }),
  /**
   *  Internal node with a sparse set of children.
   *
   *  Uses a bitmap and array to pack children.
   *
   *  @member edit Edit of the node.
   *  @member mask Bitmap that encode the positions of children in the array.
   *  @member children Array of child nodes.
   */
  IndexedNode = (edit: number, mask: number, children: any[]): any => ({
    type: IndexType,
    edit: edit,
    mask: mask,
    children: children,
    _modify: IndexedNode__modify
  }),
  /**
   *  Internal node with many children.
   *
   *  @member edit Edit of the node.
   *  @member size Number of children.
   *  @member children Array of child nodes.
   */
  ArrayNode = (edit: number, size: number, children: any[]): any => ({
    type: ArrayType,
    edit: edit,
    size: size,
    children: children,
    _modify: ArrayNode__modify
  }),
  /**
   *  Is `node` a leaf node?
   */
  isLeaf = (node: any): boolean =>
    node === empty || node.type === LeafType || node.type === CollisionType,
  /* Internal node operations.
   ******************************************************************************/
  /**
   *  Expand an indexed node into an array node.
   *
   *  @param edit Current edit.
   *  @param frag Index of added child.
   *  @param child Added child.
   *  @param bitmap Index node mask before child added.
   *  @param subNodes Index node children before child added.
   */
  expand = (
    edit: number,
    frag: number,
    child: any,
    bitmap: number,
    subNodes: any[]
  ): any => {
    const arr: any[] = []
    let bit = bitmap
    let count = 0
    for (let i = 0; bit; ++i) {
      if (bit & 1) arr[i] = subNodes[count++]
      bit >>>= 1
    }
    arr[frag] = child
    return ArrayNode(edit, count + 1, arr)
  },
  /**
   *  Collapse an array node into a indexed node.
   *
   *  @param edit Current edit.
   *  @param count Number of elements in new array.
   *  @param removed Index of removed element.
   *  @param elements Array node children before remove.
   */
  pack = (
    edit: number,
    count: number,
    removed: number,
    elements: any[]
  ): any => {
    const children: any[] = new Array(count - 1)
    let g = 0
    let bitmap = 0
    for (let i = 0, len = elements.length; i < len; ++i) {
      if (i !== removed) {
        const elem = elements[i]
        if (elem && !isEmptyNode(elem)) {
          children[g++] = elem
          bitmap |= 1 << i
        }
      }
    }
    return IndexedNode(edit, bitmap, children)
  },
  /**
   *  Merge two leaf nodes.
   *
   *  @param shift Current shift.
   *  @param h1 Node 1 hash.
   *  @param n1 Node 1.
   *  @param h2 Node 2 hash.
   *  @param n2 Node 2.
   */
  mergeLeaves = (
    edit: number,
    shift: number,
    h1: number,
    n1: any,
    h2: number,
    n2: any
  ): any => {
    if (h1 === h2) return Collision(edit, h1, [n2, n1])

    const subH1 = hashFragment(shift, h1),
      subH2 = hashFragment(shift, h2)
    return IndexedNode(
      edit,
      toBitmap(subH1) | toBitmap(subH2),
      subH1 === subH2
        ? [mergeLeaves(edit, shift + BucketBits, h1, n1, h2, n2)]
        : subH1 < subH2
          ? [n1, n2]
          : [n2, n1]
    )
  },
  /**
   *  Update an entry in a collision list.
   *
   *  @param mutate Should mutation be used?
   *  @param edit Current edit.
   *  @param keyEq Key compare function.
   *  @param h Hash of collision.
   *  @param list Collision list.
   *  @param f Update function.
   *  @param k Key to update.
   *  @param size Size ref.
   */
  updateCollisionList = (
    mutate: boolean,
    edit: number,
    keyEq: KeyEqFn,
    h: number,
    list: any[],
    f: UpdateFn,
    k: any,
    size: SizeRef
  ): any[] => {
    const len = list.length
    for (let i = 0; i < len; ++i) {
      const child = list[i]
      if (keyEq(k, child.key)) {
        const value = child.value,
          newValue = f(value)
        if (newValue === value) return list

        if (newValue === nothing) {
          --size.value
          return arraySpliceOut(mutate, i, list)
        }
        return arrayUpdate(mutate, i, Leaf(edit, h, k, newValue), list)
      }
    }

    const newValue = f()
    if (newValue === nothing) return list
    ++size.value
    return arrayUpdate(mutate, len, Leaf(edit, h, k, newValue), list)
  },
  /** Tells whether the node belongs to the current edit session, so it can be changed in place. */
  canEditNode = (edit: number, node: any): boolean => edit === node.edit,
  /** Stores the new fields of a node in place when its edit session owns it; else returns the copy `copy` builds. */
  updateNode = (
    node: any,
    canEdit: boolean,
    fields: Record<string, any>,
    copy: () => any
  ): any => {
    if (!canEdit) return copy()
    Object.assign(node, fields)
    return node
  },
  /** Adds the entry of `k` next to `node`, unless `f` has no value for it; returns the node to use in its place. */
  addLeafBeside = (
    node: any,
    edit: number,
    shift: number,
    f: UpdateFn,
    h: number,
    k: any,
    size: SizeRef
  ): any => {
    const v = f()
    if (v === nothing) return node
    ++size.value
    return mergeLeaves(edit, shift, node.hash, node, h, Leaf(edit, h, k, v))
  }

/* Editing
 ******************************************************************************/
/** Updates a leaf for the key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
function Leaf__modify(this: any, ...args: ModifyArgs): any {
  const [edit, keyEq, shift, f, h, k, size] = args
  if (keyEq(k, this.key)) {
    const v = f(this.value)
    if (v === this.value) return this
    if (v === nothing) {
      --size.value
      return empty
    }
    if (canEditNode(edit, this)) {
      this.value = v
      return this
    }
    return Leaf(edit, h, k, v)
  }
  return addLeafBeside(this, edit, shift, f, h, k, size)
}

/** Updates a collision node for the key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
function Collision__modify(this: any, ...args: ModifyArgs): any {
  const [edit, keyEq, shift, f, h, k, size] = args
  if (h === this.hash) {
    const canEdit = canEditNode(edit, this),
      list = updateCollisionList(
        canEdit,
        edit,
        keyEq,
        this.hash,
        this.children,
        f,
        k,
        size
      )
    if (list === this.children) return this

    return list.length > 1 ? Collision(edit, this.hash, list) : list[0] // collapse single element collision list
  }
  return addLeafBeside(this, edit, shift, f, h, k, size)
}

/** Updates an indexed node for the key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
function IndexedNode__modify(this: any, ...args: ModifyArgs): any {
  const [edit, keyEq, shift, f, h, k, size] = args,
    mask = this.mask,
    children = this.children,
    frag = hashFragment(shift, h),
    bit = toBitmap(frag),
    indx = fromBitmap(mask, bit),
    exists = mask & bit,
    current = exists ? children[indx] : empty,
    child = current._modify(edit, keyEq, shift + BucketBits, f, h, k, size)

  if (current === child) return this

  const canEdit = canEditNode(edit, this),
    commit = (bitmap: number, newChildren: any[]): any =>
      updateNode(this, canEdit, { mask: bitmap, children: newChildren }, () =>
        IndexedNode(edit, bitmap, newChildren)
      )
  if (exists && isEmptyNode(child)) {
    // remove
    const bitmap = mask & ~bit
    if (!bitmap) return empty
    if (children.length <= 2 && isLeaf(children[indx ^ 1]))
      return children[indx ^ 1] // collapse

    return commit(bitmap, arraySpliceOut(canEdit, indx, children))
  }
  if (!exists && !isEmptyNode(child)) {
    // add
    if (children.length >= MAX_INDEX_NODE)
      return expand(edit, frag, child, mask, children)

    return commit(mask | bit, arraySpliceIn(canEdit, indx, child, children))
  }
  // modify
  return commit(mask, arrayUpdate(canEdit, indx, child, children))
}

/** Updates an array node for the key. */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
function ArrayNode__modify(this: any, ...args: ModifyArgs): any {
  const [edit, keyEq, shift, f, h, k, size] = args,
    children = this.children,
    frag = hashFragment(shift, h),
    child = children[frag],
    count = this.size,
    newChild = (child || empty)._modify(
      edit,
      keyEq,
      shift + BucketBits,
      f,
      h,
      k,
      size
    )

  if (child === newChild) return this

  const canEdit = canEditNode(edit, this),
    commit = (newCount: number, newChildren: any[]): any =>
      updateNode(this, canEdit, { size: newCount, children: newChildren }, () =>
        ArrayNode(edit, newCount, newChildren)
      )
  if (isEmptyNode(child) && !isEmptyNode(newChild)) {
    // add
    return commit(count + 1, arrayUpdate(canEdit, frag, newChild, children))
  }
  if (!isEmptyNode(child) && isEmptyNode(newChild)) {
    // remove
    if (count - 1 <= MIN_ARRAY_NODE)
      return pack(edit, count - 1, frag, children)
    return commit(count - 1, arrayUpdate(canEdit, frag, empty, children))
  }
  // modify
  return commit(count, arrayUpdate(canEdit, frag, newChild, children))
}

// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
empty._modify = (...args: ModifyArgs): any => {
  const [edit, , , f, h, k, size] = args,
    v = f()
  if (v === nothing) return empty
  ++size.value
  return Leaf(edit, h, k, v)
}

/*
 ******************************************************************************/
/** A persistent map implemented as a hash array mapped trie. */
class HamtMap {
  /** Whether updates change this map in place. */
  _editable: number
  /** The identifier of the current in-place edit session. */
  _edit: number
  /** The key equality and hash functions. */
  _config: HamtConfig
  /** The root node of the trie. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  _root: any
  /** The number of entries. */
  _size: number

  /**
   * Creates the instance; callers use the static factories.
   */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  constructor(
    editable: number,
    edit: number,
    config: HamtConfig,
    root: any,
    size: number
  ) {
    this._editable = editable
    this._edit = edit
    this._config = config
    this._root = root
    this._size = size
  }

  /** A map around the new root, updated in place when the map is mutable. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  setTree(newRoot: any, newSize: number): HamtMap {
    if (this._editable) {
      this._root = newRoot
      this._size = newSize
      return this
    }
    return newRoot === this._root
      ? this
      : new HamtMap(this._editable, this._edit, this._config, newRoot, newSize)
  }

  /** The value for the key, as an `Option`. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  get(key: any, alt?: any): any {
    return tryGet(alt, key, this)
  }

  /** Tells whether the key is in the map. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  has(key: any): boolean {
    return has(key, this)
  }

  /** A map where the update function replaces the value of the key. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  modify(key: any, f: UpdateFn): HamtMap {
    return modify(f, key, this)
  }

  /** A map with the key bound to the value. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  set(key: any, value: any): HamtMap {
    return set(key, value, this)
  }

  /** A copy without the given element or key. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  remove(key: any): HamtMap {
    return remove(key, this)
  }

  /** Starts in-place updates; call `endMutation` when done. */
  beginMutation(): HamtMap {
    return beginMutation(this)
  }

  /** Ends the in-place updates started by `beginMutation`. */
  endMutation(): HamtMap {
    return endMutation(this)
  }

  /** Runs the function with an in-place updatable map, then ends the mutation. */
  mutate(f: (map: HamtMap) => void): HamtMap {
    return mutate(f, this)
  }

  /** An iterator over the `[key, value]` entries of a map. */
  entries(): MapIterator {
    return entries(this)
  }

  /** An iterator over the elements. */
  [Symbol.iterator](): MapIterator {
    return entries(this)
  }

  /** An iterator over the keys of a map. */
  keys(): MapIterator {
    return keys(this)
  }

  /** An iterator over the values of a map. */
  values(): MapIterator {
    return values(this)
  }

  /** Folds the entries into one value. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  fold<Z>(f: (acc: Z, value: any, key: any) => Z, z: Z): Z {
    return fold(f, z, this)
  }

  /** An empty map with the same key equality and hash functions. */
  emptyLike(): HamtMap {
    return create({ hash: this._config.hash, keyEq: this._config.keyEq })
  }

  /** The number of entries. */
  get size(): number {
    return this._size
  }
}

/* Queries
 ******************************************************************************/
/**
 *  Lookup the value for `key` in `map` using a custom `hash`.
 *
 *  Returns the value or `alt` if none.
 */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
const tryGetHash = (alt: any, hash: number, key: any, map: HamtMap): any => {
    let node = map._root
    let shift = 0
    const keyEq = map._config.keyEq
    while (true) {
      if (node.type === LeafType) {
        return keyEq(key, node.key) ? node.value : alt
      }
      if (node.type === CollisionType) {
        if (hash === node.hash) {
          const children = node.children
          for (let i = 0, len = children.length; i < len; ++i) {
            const child = children[i]
            if (keyEq(key, child.key)) return child.value
          }
        }
        return alt
      }
      if (node.type === IndexType) {
        const frag = hashFragment(shift, hash),
          bit = toBitmap(frag)
        if (!(node.mask & bit)) return alt
        node = node.children[fromBitmap(node.mask, bit)]
        shift += BucketBits
        continue
      }
      if (node.type === ArrayType) {
        node = node.children[hashFragment(shift, hash)]
        if (!node) return alt
        shift += BucketBits
        continue
      }
      return alt
    }
  },
  /**
   *  Lookup the value for `key` in `map` using internal hash function.
   *
   *  @see `tryGetHash`
   */
  tryGet = (alt: any, key: any, map: HamtMap): any =>
    tryGetHash(alt, map._config.hash(key), key, map),
  /**
   *  Does an entry exist for `key` in `map`? Uses custom `hash`.
   */
  hasHash = (hash: number, key: any, map: HamtMap): boolean =>
    tryGetHash(nothing, hash, key, map) !== nothing,
  /**
   *  Does an entry exist for `key` in `map`? Uses internal hash function.
   */
  has = (key: any, map: HamtMap): boolean =>
    hasHash(map._config.hash(key), key, map),
  /** The default key equality: strict equality. */
  defKeyCompare: KeyEqFn = (x, y) => x === y,
  /**
   *  Create an empty map.
   *
   *  @param config Configuration.
   */
  create = (config?: Partial<HamtConfig>): HamtMap =>
    new HamtMap(
      0,
      0,
      {
        keyEq: (config && config.keyEq) || defKeyCompare,
        hash: (config && config.hash) || hash
      },
      empty,
      0
    ),
  /**
   *  Empty map.
   */
  emptyMap: HamtMap = create(),
  /* Updates
   ******************************************************************************/
  /**
   *  Alter the value stored for `key` in `map` using function `f` using
   *  custom hash.
   *
   *  `f` is invoked with the current value for `k` if it exists,
   *  or no arguments if no such value exists. `modify` will always either
   *  update or insert a value into the map.
   *
   *  Returns a map with the modified value. Does not alter `map`.
   */
  modifyHash = (f: UpdateFn, hash: number, key: any, map: HamtMap): HamtMap => {
    const size: SizeRef = { value: map._size },
      newRoot = map._root._modify(
        map._editable ? map._edit : NaN,
        map._config.keyEq,
        0,
        f,
        hash,
        key,
        size
      )
    return map.setTree(newRoot, size.value)
  },
  /**
   *  Alter the value stored for `key` in `map` using function `f` using
   *  internal hash function.
   *
   *  @see `modifyHash`
   */
  modify = (f: UpdateFn, key: any, map: HamtMap): HamtMap =>
    modifyHash(f, map._config.hash(key), key, map),
  /**
   *  Store `value` for `key` in `map` using custom `hash`.
   *
   *  Returns a map with the modified value. Does not alter `map`.
   */
  setHash = (hash: number, key: any, value: any, map: HamtMap): HamtMap =>
    modifyHash(constant(value), hash, key, map),
  /**
   *  Store `value` for `key` in `map` using internal hash function.
   *
   *  @see `setHash`
   */
  set = (key: any, value: any, map: HamtMap): HamtMap =>
    setHash(map._config.hash(key), key, value, map),
  /**
   *  Remove the entry for `key` in `map`.
   *
   *  Returns a map with the value removed. Does not alter `map`.
   */
  del = constant(nothing),
  /** A map without the key, whose hash is given. */
  removeHash = (hash: number, key: any, map: HamtMap): HamtMap =>
    modifyHash(del, hash, key, map),
  /**
   *  Remove the entry for `key` in `map` using internal hash function.
   *
   *  @see `removeHash`
   */
  remove = (key: any, map: HamtMap): HamtMap =>
    removeHash(map._config.hash(key), key, map),
  /* Mutation
   ******************************************************************************/
  /**
   *  Mark `map` as mutable.
   */
  beginMutation = (map: HamtMap): HamtMap =>
    new HamtMap(
      map._editable + 1,
      map._edit + 1,
      map._config,
      map._root,
      map._size
    ),
  /**
   *  Mark `map` as immutable.
   */
  endMutation = (map: HamtMap): HamtMap => {
    map._editable = map._editable && map._editable - 1
    return map
  },
  /**
   *  Mutate `map` within the context of `f`.
   *  @param f
   *  @param map HAMT
   */
  mutate = (f: (map: HamtMap) => void, map: HamtMap): HamtMap => {
    const transient = beginMutation(map)
    f(transient)
    return endMutation(transient)
  },
  /* Traversal
   ******************************************************************************/
  /**
   *  Apply a continuation.
   */
  appk = (k: any): VisitState | undefined =>
    k && lazyVisitChildren(k[0], k[1], k[2], k[3], k[4]),
  /**
   *  Recursively visit all values stored in an array of nodes lazily.
   */
  lazyVisitChildren = (
    len: number,
    children: any[],
    i: number,
    f: (node: any) => any,
    k: any
  ): VisitState | undefined => {
    while (i < len) {
      const child = children[i++]
      if (child && !isEmptyNode(child))
        return lazyVisit(child, f, [len, children, i, f, k])
    }
    return appk(k)
  },
  /**
   *  Recursively visit all values stored in `node` lazily.
   */
  lazyVisit = (
    node: any,
    f: (node: any) => any,
    k?: any
  ): VisitState | undefined => {
    if (node.type === LeafType) {
      return {
        value: f(node),
        rest: k
      }
    }
    if (
      node.type === CollisionType ||
      node.type === ArrayType ||
      node.type === IndexType
    ) {
      const children = node.children
      return lazyVisitChildren(children.length, children, 0, f, k)
    }
    return appk(k)
  },
  /** The result of an exhausted iterator. */
  Done: any = {
    done: true
  }

/**
 *  Javascript iterator over a map.
 */
class MapIterator {
  /** The state of the traversal. */
  v: VisitState | undefined

  /**
   * Creates the instance; callers use the static factories.
   *
   * @param next the next
   */
  constructor(v: VisitState | undefined) {
    this.v = v
  }

  /** The next entry of the iteration. */
  // any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
  next(): any {
    if (!this.v) return Done
    const v0 = this.v
    this.v = appk(v0.rest)
    return v0
  }

  /** An iterator over the elements. */
  [Symbol.iterator](): this {
    return this
  }
}

/**
 *  Lazily visit each value in map with function `f`.
 */
// any-boundary: the trie stores keys, values and nodes of any type; HashMap and HashSet give them their types
const visit = (map: HamtMap, f: (node: any) => any): MapIterator =>
    new MapIterator(lazyVisit(map._root, f)),
  /**
   *  Get a Javascsript iterator of `map`.
   *
   *  Iterates over `[key, value]` arrays.
   */
  toPair = (x: any): [any, any] => [x.key, x.value],
  /** An iterator over the `[key, value]` entries of a map. */
  entries = (map: HamtMap): MapIterator => visit(map, toPair),
  /**
   *  Get array of all keys in `map`.
   *
   *  Order is not guaranteed.
   */
  toKey = (x: any): any => x.key,
  /** An iterator over the keys of a map. */
  keys = (map: HamtMap): MapIterator => visit(map, toKey),
  /**
   *  Get array of all values in `map`.
   *
   *  Order is not guaranteed, duplicates are preserved.
   */
  toValue = (x: any): any => x.value,
  /** An iterator over the values of a map. */
  values = (map: HamtMap): MapIterator => visit(map, toValue),
  /* Fold
   ******************************************************************************/
  /**
   *  Visit every entry in the map, aggregating data.
   *
   *  Order of nodes is not guaranteed.
   *
   *  @param f Function mapping accumulated value, value, and key to new value.
   *  @param z Starting value.
   *  @param m HAMT
   */
  fold = <Z>(f: (acc: Z, value: any, key: any) => Z, z: Z, m: HamtMap): Z => {
    const root = m._root
    if (root.type === LeafType) return f(z, root.value, root.key)

    const toVisit: any[][] = [root.children]
    let children: any[] | undefined
    while ((children = toVisit.pop())) {
      for (let i = 0, len = children.length; i < len;) {
        const child = children[i++]
        if (child && child.type) {
          if (child.type === LeafType) {
            z = f(z, child.value, child.key)
            continue
          }
          toVisit.push(child.children)
        }
      }
    }
    return z
  },
  /* Aggregate
   ******************************************************************************/
  /* Export
   ******************************************************************************/
  /** The module's entry points: `create` and `empty`. */
  hamt = {
    create,
    empty: emptyMap
  }

export default hamt
