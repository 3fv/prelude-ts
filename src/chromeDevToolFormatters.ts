//  http://bit.ly/object-formatters

/** Displays one kind of collection in the Chrome devtools. */
// any-boundary: the devtools hand the formatter objects of any type
interface ElementHandler {
  /** Tells whether the object is displayed by this handler. */
  isElement(object: any): boolean
  /** The one-line header shown for the object. */
  getHeader(object: any): any
  /** Tells whether the object can be expanded. */
  hasBody(elt: any): boolean
  /** The expanded content of the object. */
  getBody(elt: any): any
}

/** The style of the expanded list of elements. */
const olStyle =
  "list-style-type:none; padding-left: 0px; margin-top: 0px; margin-bottom: 0px; margin-left: 12px"

/** The expanded content of a collection, built from its `toArray()`. */
// any-boundary: the devtools hand the formatter objects of any type
function getWithToArrayBody(elt: any): any {
  return [
    "ol",
    { style: olStyle },
    ...elt
      .toArray()
      .map((x: any, idx: number) => [
        "li",
        {},
        ["span", { style: "color: rgb(136, 19, 145);" }, idx + ": "],
        ["object", { object: x }]
      ])
  ]
}

/** Displays a kind of collection which expands into its elements. */
class CollectionHandler implements ElementHandler {
  /**
   * @param name the name the header starts with
   * @param members the members which tell this kind of collection apart
   * @param showsLength whether the header shows the length, which is left out for streams as they may be infinite
   */
  constructor(
    private readonly name: string,
    private readonly members: string[],
    private readonly showsLength = true
  ) {}

  /** Tells whether the object is displayed by this handler. */
  // any-boundary: the devtools hand the formatter objects of any type
  isElement(object: any): boolean {
    return (
      object.hashCode &&
      object.equals &&
      this.members.every(member => object[member])
    )
  }

  /** The one-line header shown for the object. */
  // any-boundary: the devtools hand the formatter objects of any type
  getHeader(object: any): any {
    return [
      "span",
      {},
      this.name + "(" + (this.showsLength ? object.length() : "?") + ")"
    ]
  }

  /** Tells whether the object can be expanded. */
  // any-boundary: the devtools hand the formatter objects of any type
  hasBody(elt: any): boolean {
    return !elt.isEmpty()
  }

  /** The expanded content of the object. */
  // any-boundary: the devtools hand the formatter objects of any type
  getBody(elt: any): any {
    return getWithToArrayBody(elt)
  }
}

/** The devtools handler of `HashMap`, which expands into its keys and values. */
class HashMapHandler extends CollectionHandler {
  /** Creates the handler of `HashMap`. */
  constructor() {
    super("HashMap", ["hamt", "valueIterable"])
  }

  /** The expanded content of the object. */
  // any-boundary: the devtools hand the formatter objects of any type
  getBody(elt: any): any {
    return [
      "ol",
      { style: olStyle },
      ...elt.toArray().map((kv: any, idx: number) => {
        // using object.create to avoid the __proto__ in the GUI
        const obj = Object.create(null)
        obj.key = kv[0]
        obj.value = kv[1]
        return [
          "li",
          {},
          ["span", { style: "color: rgb(136, 19, 145);" }, idx + ": "],
          ["object", { object: obj }]
        ]
      })
    ]
  }
}

/** The handlers of every collection kind. */
const handlers = [
  new CollectionHandler("Vector", ["replace", "sortOn", "_list"]),
  // not going to behave well with infinite streams, so no length is shown
  new CollectionHandler("Stream", ["sortBy", "cycle", "toVector"], false),
  new CollectionHandler("List", ["sortBy", "toVector"]),
  new CollectionHandler("HashSet", ["hamt", "intersect"]),
  new HashMapHandler()
]

/** The handler which displays the object, if any. */
// any-boundary: the devtools hand the formatter objects of any type
function getHandler(object: any): ElementHandler | undefined {
  return handlers.find(h => h.isElement(object))
}

/** The formatter registered with the Chrome devtools. */
// any-boundary: the devtools hand the formatter objects of any type, and the window holds the list of formatters as an undeclared global
const formatter = {
    header: (object: any, _config: any): any => {
      const handler = getHandler(object)
      return handler ? handler.getHeader(object) : null
    },
    hasBody: (object: any, _config: any): boolean => {
      const handler = getHandler(object)
      return handler ? handler.hasBody(object) : false
    },
    body: (object: any, _config: any): any => {
      const handler = getHandler(object)
      return handler ? handler.getBody(object) : null
    }
  },
  /** The browser window, which holds the list of devtools formatters. */
  devtoolsWindow = <any>window
if (!devtoolsWindow.devtoolsFormatters) {
  devtoolsWindow.devtoolsFormatters = []
}
devtoolsWindow.devtoolsFormatters.push(formatter)
