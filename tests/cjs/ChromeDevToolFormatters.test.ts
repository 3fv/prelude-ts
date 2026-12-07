import { afterEach, describe, expect, jest, test } from "@jest/globals"

/** A Chrome developer tools custom formatter. */
// unknown-boundary: the value is a payload of unknown shape under test
// any-boundary: the test passes values outside the declared types to check the runtime behaviour
interface Formatter {
  /** The formatted header of `object`, or null. */
  header: (object: unknown, config: unknown) => unknown
  /** True when `object` has an expandable body. */
  hasBody: (object: unknown, config: unknown) => boolean
  /** The formatted body of `object`. */
  body: (object: unknown, config: unknown) => any
}

/** The part of the `window` global the formatters register on. */
interface StubWindow {
  /** The custom formatters registered for the developer tools. */
  devtoolsFormatters?: Formatter[]
}

/** The global object, as far as the test reaches into it. */
interface WindowHolder {
  /** The stubbed window. */
  window?: StubWindow
}

/** A loaded formatter and the window it registered on. */
interface LoadedFormatter {
  /** The registered formatter. */
  formatter: Formatter
  /** The window it registered on. */
  stub: StubWindow
}

/** Loads the formatters module against a stubbed `window` global. */
const loadWithWindow = (stub: StubWindow): void => {
    const globals = globalThis as WindowHolder
    globals.window = stub
    jest.isolateModules(() => {
      require("@3fv/prelude-ts/chromeDevToolFormatters")
    })
  },
  /** Loads the formatters module and returns its formatter with the stub window. */
  load = (): LoadedFormatter => {
    const stub: StubWindow = {}
    loadWithWindow(stub)
    return { formatter: stub.devtoolsFormatters![0], stub }
  },
  /** The library classes, loaded after each formatter module load. */
  { HashMap, HashSet, LinkedList, Option, Stream, Vector } =
    require("@3fv/prelude-ts") as typeof import("@3fv/prelude-ts")

afterEach(() => {
  delete (globalThis as WindowHolder).window
})

describe("ChromeDevToolFormatters registration", () => {
  test("creates devtoolsFormatters when the window has none", () => {
    const { stub } = load()
    expect(stub.devtoolsFormatters).toHaveLength(1)
  })

  test("appends to the devtoolsFormatters the window already has", () => {
    const existing = {} as Formatter,
      stub: StubWindow = { devtoolsFormatters: [existing] }
    loadWithWindow(stub)
    expect(stub.devtoolsFormatters).toHaveLength(2)
    expect(stub.devtoolsFormatters![0]).toBe(existing)
  })
})

describe("ChromeDevToolFormatters formatting", () => {
  const { formatter } = load()

  test("ignores objects it does not know", () => {
    const unknown = Option.of(1)
    expect(formatter.header(unknown, {})).toBeNull()
    expect(formatter.hasBody(unknown, {})).toBe(false)
    expect(formatter.body(unknown, {})).toBeNull()
  })

  test("formats a Vector", () => {
    const vec = Vector.of(1, 2)
    expect(formatter.header(vec, {})).toEqual(["span", {}, "Vector(2)"])
    expect(formatter.hasBody(vec, {})).toBe(true)
    expect(formatter.hasBody(Vector.empty(), {})).toBe(false)
    const body = formatter.body(vec, {})
    expect(body[0]).toBe("ol")
    expect(body).toHaveLength(4)
    expect(body[2][3]).toEqual(["object", { object: 1 }])
  })

  test("formats a Stream", () => {
    const stream = Stream.of(1, 2)
    expect(formatter.header(stream, {})).toEqual(["span", {}, "Stream(?)"])
    expect(formatter.hasBody(stream, {})).toBe(true)
    expect(formatter.body(stream, {})).toHaveLength(4)
  })

  test("formats a LinkedList", () => {
    const list = LinkedList.of(1, 2)
    expect(formatter.header(list, {})).toEqual(["span", {}, "List(2)"])
    expect(formatter.hasBody(list, {})).toBe(true)
    expect(formatter.body(list, {})).toHaveLength(4)
  })

  test("formats a HashSet", () => {
    const set = HashSet.of(1, 2)
    expect(formatter.header(set, {})).toEqual(["span", {}, "HashSet(2)"])
    expect(formatter.hasBody(set, {})).toBe(true)
    expect(formatter.body(set, {})).toHaveLength(4)
  })

  test("formats a HashMap", () => {
    const map = HashMap.of<number, string>([1, "a"], [2, "b"])
    expect(formatter.header(map, {})).toEqual(["span", {}, "HashMap(2)"])
    expect(formatter.hasBody(map, {})).toBe(true)
    expect(formatter.hasBody(HashMap.empty(), {})).toBe(false)
    const body = formatter.body(map, {}),
      entry = body[2][3][1].object
    expect(body[0]).toBe("ol")
    expect(body).toHaveLength(4)
    expect(Object.getPrototypeOf(entry)).toBeNull()
    expect([entry.key, entry.value]).toBeDefined()
  })
})
