# Changelog

## Unreleased

### Changed (breaking)

- Requires `@3fv/guard` 2: the dependency range is `^2.0.0`.
- **Renamed deep paths.** The file names follow the naming standard, and every
  file under the `./*` export is a published path, so these paths are renamed.
  Migration: change the import path. `./Comparison` is `./comparison`,
  `./Contract` is `./contract`, `./Function` is `./function`, `./SeqHelpers` is
  `./seqHelpers`, `./ChromeDevToolFormatters` is `./chromeDevToolFormatters`,
  `./Tuple2` is `./tuple` (the `Tuple2` class keeps its name),
  `./toStringHelper` is `./toStringUtils` (the `toStringHelper` function keeps
  its name) and `./internal/hamt_plus/hamt` is `./internal/hamt-plus/hamt`. The
  members of the internal module's default export are `create` and `empty`;
  `make` is renamed `create`.
- **`preludeTsContractViolationCb`** is renamed `preludeTSContractViolationCb`
  (`TS` is a registered acronym). Migration: use the new name.
- **Declaration changes.** The types below changed in a way that can matter to a
  type check, never at run time:
  - `Option.getOrNull` (`Some`, `None`) is declared as returning `T` instead of
    `T | null`; it still returns `null` for a none. Migration: none at run time;
    code that narrowed on the `| null` union keeps working with `isNil`.
  - `Option.match` (`Some`, `None`) takes `OptionMatchCases<T, U>` and
    `Either.match` (`Left`, `Right`) takes `EitherMatchCases<L, R, U>`; both are
    new exported interfaces with the shape the inline types had.
  - `FutureDisposerMode` is derived from the new enum `FutureDisposerModeKind`
    and is still the union of the strings `"then-catch"` and `"finally"`;
    `Future.traverse` takes `FutureConcurrencyLimit`
    (`{ maxConcurrent: number }`) as its options.
  - `HasEquals`, `SortOnSpec` and `SortBySpec` are interfaces instead of type
    aliases of object types, and `ToOrderable` sort keys of `sortOn` use the new
    interface `DescendingOrderable` for `{ desc: ... }`. Migration: an
    `implements` or `extends` clause works as before; a declaration merge or an
    intersection of the old alias needs the interface.
  - `HashMap.ofObjectDictionary`, `HashMap.toObjectDictionary` and
    `IMap.toObjectDictionary` use `Record<string, V>` for the dictionary type.
  - `toStringHelper` types its options as the new interface `ToStringStyle`.
  - The parameters an implementation does not use are named with a leading `_`
    in the declarations of `EitherStatic`, `Left`, `Right`, `Some`, `None`,
    `ConsLinkedList`, `EmptyLinkedList`, `ConsStream`, `EmptyStream` and
    `typeGuard` (`_typeWitness`); the types are the same, only an argument
    comment or a named-argument tool sees the names. `ConsLinkedList` and
    `ConsStream` gain a protected static `walkWhile`.
  - `./seqHelpers` also exports `iterateSeq`, `singleOf`, `equalsEmpty` and the
    interface `Sized`, which the collections share.

- **Internal HAMT module.** `internal/hamt-plus/hamt` keeps only its `default`
  export, whose `create` and `empty` members are what the collections use; its
  type is now that narrower object. These named exports are removed: `hash`,
  `HamtMap`, `MapIterator`, `tryGetHash`, `tryGet`, `getHash`, `get`, `hasHash`,
  `has`, `make`, `isEmpty`, `modifyHash`, `modify`, `setHash`, `set`,
  `removeHash`, `remove`, `beginMutation`, `endMutation`, `mutate`, `entries`,
  `keys`, `values`, `fold`, `forEach`, `count`, `empty` and `hamt`. Migration:
  use `HashMap` and `HashSet`, or the default export's methods. The map
  instances also lose the methods nothing used: `tryGetHash`, `tryGet`,
  `getHash`, `hasHash`, `isEmpty`, `modifyHash`, `setHash`, `removeHash`,
  `deleteHash`, `delete`, `forEach` and `count`.
- **`./internal/hamt_plus/index`** is removed; it was never reachable through
  the package `exports`. Import `internal/hamt-plus/hamt` instead.

### Changed

- **Dependencies.** `hamt_plus` is no longer a dependency: its trie is kept in
  `src/internal/hamt-plus`. The dependencies are `@3fv/guard` and `list`.
- **Docs.** `pnpm run docs` builds the API reference with typedoc 0.28 into
  `build/docs`; the `docgen` script and its HTML post-processing are removed.

### Fixed

- **Breaking fix:** `minBy` and `maxBy` (`SeqHelpers.minBy` / `SeqHelpers.maxBy`
  and the `minBy` / `maxBy` methods of `Vector`, `LinkedList`, `Stream` and
  `HashSet`) returned the opposite element: with `(a, b) => a - b`, `minBy`
  returned the largest element and `maxBy` the smallest. They now match their
  documentation: `minBy` returns the smallest and `maxBy` the largest.
  Migration: callers that relied on the old result swap the two methods, or
  reverse the comparison (`(a, b) => b - a`).
- `Future.disposer(fn, "then-catch")` fails the future with the disposer's error
  when the disposer throws synchronously or returns a rejected promise, after a
  value and after a failure. A rejected disposer used to be ignored. Migration:
  catch errors inside the disposer to keep the old behaviour.
- `HashMap.equals` treats `undefined` as a real value: two maps holding
  `undefined` under the same key are equal (they used to be unequal).
- `constFalse()` returned `true`; it returns `false`.
- `Tuple2.equals` returned `false` for two equal tuples whose first element is
  falsy (`0`, `""`, `false`, `null`).
- `LinkedList.equals` and `Stream.equals` never returned when both lists had
  `undefined` at the same position.
- `LinkedList.empty().equals(x)` and `Stream.empty().equals(x)` threw a
  `TypeError` for a value that is not a collection; they return `false`.
- `HashSet.hashCode` and `HashMap.hashCode` only took the last visited entry
  into account, so equal collections holding keys with the same hash could have
  different hash codes. They now sum the hashes of all entries.
- `Future.disposer(fn, "then-catch")` passed the value to the disposer wrapped
  in an array (`[value]`); it passes the value.
- `Future.disposer` carried unreachable already-invoked handling; removed
  without a change in behaviour.
