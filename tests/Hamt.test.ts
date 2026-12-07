import { describe, expect, test } from "@jest/globals"
import hamt from "@3fv/prelude-ts/internal/hamt-plus/hamt"
import { identity } from "./helpers/valueUtils"

/** A persistent map of the vendored hash array mapped trie. */
type Hamt = ReturnType<typeof hamt.create>

/** A deterministic pseudo random generator, so that failures replay. */
const createRandom = (seed: number) => () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) | 0
    return (seed >>> 8) / 0x1000000
  },
  /** The content of a map, sorted by key. */
  contentOf = (map: Hamt): Array<[number, string]> =>
    (Array.from(map.entries()) as Array<[number, string]>).sort(
      (a, b) => a[0] - b[0]
    ),
  /** The content of a model map, sorted by key. */
  contentOfModel = (model: Map<number, string>): Array<[number, string]> =>
    Array.from(model.entries()).sort((a, b) => a[0] - b[0]),
  /** Hash functions: one spreading the keys, one forcing many collisions. */
  hashers: Array<[string, (k: number) => number]> = [
    ["identity", identity],
    ["wide", k => k * 33],
    ["colliding", k => k % 7],
    ["single", () => 3]
  ]

describe("hamt against a model", () => {
  describe.each(hashers)("with the %s hash", (_name, hash) => {
    // any-boundary: the test passes values outside the declared types to check the runtime behaviour
    // raw-null-guard: the test checks the raw value the library returned
    const run = (mutable: boolean) => {
      const random = createRandom(42),
        model = new Map<number, string>(),
        assertSame = (map: Hamt) => {
          expect(map.size).toBe(model.size)
          expect(contentOf(map)).toEqual(contentOfModel(model))
          for (let k = 0; k < 120; k++) {
            expect(map.get(k)).toBe(model.get(k))
            expect(map.has(k)).toBe(model.has(k))
          }
        },
        /** Applies the operation `op` (a random number below one) to the map and to the model. */
        applyStep = (current: Hamt, key: number, op: number, step: number) => {
          if (op < 0.5) {
            const value = "v" + step
            model.set(key, value)
            return current.set(key, value)
          }
          if (op < 0.8) {
            model.delete(key)
            return current.remove(key)
          }
          if (op < 0.9) {
            // updating with the very same value changes nothing
            if (!model.has(key)) model.set(key, "kept")
            return current.modify(key, (v: any) =>
              v === undefined ? "kept" : v
            )
          }
          model.set(key, model.has(key) ? model.get(key) + "!" : "new")
          return current.modify(key, (v: any) =>
            v === undefined ? "new" : v + "!"
          )
        }
      let map: Hamt = hamt.create({ hash })
      if (mutable) map = map.beginMutation()
      for (let step = 0; step < 1500; step++) {
        const key = Math.floor(random() * 120),
          op = random()
        map = applyStep(map, key, op, step)
        if (step % 100 === 0) assertSame(map)
      }
      assertSame(map)
      return map
    }

    test("persistent updates", () => {
      run(false)
    })
    test("mutation", () => {
      run(true).endMutation()
    })
  })
})

describe("hamt behaviour", () => {
  test("the empty map is empty and never changes", () => {
    expect(hamt.empty.size).toBe(0)
    expect(hamt.empty.get(1)).toBeUndefined()
    expect(hamt.empty.has(1)).toBe(false)
    expect(Array.from(hamt.empty.entries())).toEqual([])
    expect(hamt.empty.set(1, 2).size).toBe(1)
    expect(hamt.empty.size).toBe(0)
  })

  test("removing a missing key returns the same map", () => {
    const map = hamt.empty.set(1, "a")
    expect(map.remove(2)).toBe(map)
    expect(hamt.empty.remove(1)).toBe(hamt.empty)
  })

  test("setting the same value returns the same map", () => {
    const map = hamt.empty.set(1, "a")
    expect(map.set(1, "a")).toBe(map)
  })

  test("persistent updates leave the source untouched", () => {
    const base = hamt.empty.set(1, "a"),
      next = base.set(2, "b").set(1, "c")
    expect(contentOf(base)).toEqual([[1, "a"]])
    expect(contentOf(next)).toEqual([
      [1, "c"],
      [2, "b"]
    ])
  })

  test("mutate edits in place and ends immutable", () => {
    const base = hamt.empty.set(1, "a"),
      next = base.mutate((m: Hamt) => {
        m.set(2, "b")
        m.remove(1)
      })
    expect(contentOf(base)).toEqual([[1, "a"]])
    expect(contentOf(next)).toEqual([[2, "b"]])
  })

  test("mutation levels nest", () => {
    const twice = hamt.empty.beginMutation().beginMutation(),
      once = twice.endMutation()
    // one level left: still edited in place
    expect(once).toBe(twice)
    expect(once.set(1, "a")).toBe(once)
    const none = once.endMutation()
    // no level left: updates produce new maps
    expect(none.set(2, "b")).not.toBe(none)
    expect(none.size).toBe(1)
    // ending more often than beginning stays immutable
    expect(none.endMutation()).toBe(none)
  })

  test("entries, keys and values iterate lazily and repeatedly", () => {
    const map = hamt.empty.set(1, "a").set(2, "b"),
      entries = map.entries()
    expect(entries[Symbol.iterator]()).toBe(entries)
    expect(Array.from(map.keys()).sort()).toEqual([1, 2])
    expect(Array.from(map.values()).sort()).toEqual(["a", "b"])
    expect(Array.from(map).length).toBe(2)
    expect(map.entries().next().done).toBeUndefined()
    const done = hamt.empty.entries()
    expect(done.next().done).toBe(true)
  })

  test("fold visits every entry, from a lone leaf to a deep tree", () => {
    const sum = (m: Hamt) =>
      m.fold((acc: number, _value: string, key: number) => acc + key, 0)
    expect(sum(hamt.empty)).toBe(0)
    expect(sum(hamt.empty.set(5, "a"))).toBe(5)
    let big: Hamt = hamt.empty
    for (let k = 0; k < 100; k++) big = big.set(k, "v")
    expect(sum(big)).toBe(4950)
    const colliding = hamt
      .create({ hash: () => 1 })
      .set(1, "a")
      .set(2, "b")
    expect(sum(colliding)).toBe(3)
  })

  test("custom key equality and hashing", () => {
    const map = hamt
      .create({
        hash: (k: string) => k.length,
        keyEq: (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
      })
      .set("Ab", 1)
    expect(map.get("aB")).toBe(1)
    expect(map.set("AB", 2).size).toBe(1)
  })

  test("string and other keys hash through the default hash", () => {
    const map = hamt.empty.set("abc", 1).set(12, 2).set(true, 3).set(null, 4)
    expect(map.get("abc")).toBe(1)
    expect(map.get(12)).toBe(2)
    expect(map.get(true)).toBe(3)
    expect(map.get(null)).toBe(4)
    expect(map.get("missing")).toBeUndefined()
  })

  test("get falls back to the given alternative", () => {
    expect(hamt.empty.get(1, "alt")).toBe("alt")
    expect(hamt.empty.set(1, "a").get(1, "alt")).toBe("a")
  })

  test("a collision node accepts a key with another hash", () => {
    const hashes: Record<string, number> = { a: 1, b: 1, c: 2, d: 33 },
      map = hamt
        .create({ hash: (k: string) => hashes[k] })
        .set("a", 1)
        .set("b", 2)
        .set("c", 3)
        .set("d", 4)
    expect(Array.from(map.keys()).sort()).toEqual(["a", "b", "c", "d"])
    // removing the missing key of a collision changes nothing
    const collision = hamt
      .create({ hash: (k: string) => hashes[k] })
      .set("a", 1)
      .set("b", 2)
    expect(collision.remove("zz")).toBe(collision)
    expect(collision.remove("a").get("b")).toBe(2)
  })

  test("an indexed node collapses into a remaining collision", () => {
    const hashes: Record<string, number> = { a: 1, b: 1, c: 2 },
      map = hamt
        .create({ hash: (k: string) => hashes[k] })
        .set("a", 1)
        .set("b", 2)
        .set("c", 3),
      collapsed = map.remove("c")
    expect(Array.from(collapsed.keys()).sort()).toEqual(["a", "b"])
    expect(collapsed.get("a")).toBe(1)
  })

  test("keys sharing a hash fragment nest one level deeper", () => {
    const hashes: Record<string, number> = { x: 1, y: 33, z: 2, w: 0 },
      create = () => hamt.create({ hash: (k: string) => hashes[k] }),
      // y after x, then x after y: both orders of the fragments
      xy = create().set("x", 1).set("y", 2),
      yx = create().set("y", 2).set("x", 1),
      zx = create().set("z", 1).set("x", 2),
      wx = create().set("w", 1).set("x", 2)
    for (const map of [xy, yx, zx, wx]) {
      expect(map.size).toBe(2)
    }
    expect(xy.get("y")).toBe(2)
    expect(yx.get("x")).toBe(1)
    expect(zx.get("z")).toBe(1)
    expect(wx.get("w")).toBe(1)
    // removing the sibling of a nested node keeps the nested node
    const nested = xy.set("z", 3),
      pruned = nested.remove("z")
    expect(Array.from(pruned.keys()).sort()).toEqual(["x", "y"])
    expect(pruned.get("x")).toBe(1)
    // removing every key of such a node leaves the empty map
    const emptied = xy.remove("x").remove("y")
    expect(emptied.size).toBe(0)
    expect(Array.from(emptied.keys())).toEqual([])
  })

  test("a deep structure shrinks back when keys are removed", () => {
    const keys = Array.from({ length: 200 }, (_, i) => i)
    let map: Hamt = hamt.create({ hash: identity })
    for (const k of keys) map = map.set(k, "v" + k)
    expect(map.size).toBe(200)
    for (const k of keys.slice().reverse()) {
      map = map.remove(k)
      expect(map.has(k)).toBe(false)
    }
    expect(map.size).toBe(0)
    expect(Array.from(map.keys())).toEqual([])
  })
})
