# prelude-ts

Credit for the library goes to its original creator; this is a maintained fork
published as `@3fv/prelude-ts`.

## Intro

prelude-ts (previously prelude.ts) is a TypeScript library which aims to make
functional programming concepts accessible and productive in TypeScript. Note
that even though it's written in TypeScript, it's perfectly usable from
JavaScript (including ES5)!

It provides
[persistent](https://en.wikipedia.org/wiki/Persistent_data_structure) immutable
collections (Vector, Set, Map, Stream), and constructs such as Option, Either,
Predicate and Future.

```typescript
Vector.of(1, 2, 3)
  .map(x => x * 2)
  .head()
// => Option.of(2)

Option.sequence(Vector.of(Option.of(1), Option.of(2)))
// => Option.of(Vector.of(1,2))

Vector.of(1, 2, 3, 4).groupBy(x => x % 2)
// => HashMap.of([0, Vector.of(2,4)],[1, Vector.of(1,3)])

Vector.of(1, 2, 3)
  .zip("a", "b", "c")
  .takeWhile(([k, v]) => k < 3)
// Vector.of([1,"a"],[2,"b"])

HashMap.of(["a", 1], ["b", 2]).get("a")
// Option.of(1)
```

The collections are also JavaScript iterables, so if you have an ES6 runtime,
you can use the `for .. of` construct on them. If you're not familiar with
immutable collections, `list.append(newItem)` keeps `list` unchanged; `append()`
returns a new list. Immutability helps reasoning about code.

You can check the
**[User Guide](https://github.com/emmanueltouzery/prelude-ts/wiki/Prelude%E2%88%92ts-user-guide)**,
and browse the
**[API documentation](http://emmanueltouzery.github.io/prelude.ts/latest/apidoc/globals.html)**,
or our **[blog](http://emmanueltouzery.github.io/blog/tags/prelude.ts.html)**.
Note that the constructors are private, and you should use static methods to
build items — for instance: `Option.of`, `Vector.of`, `Vector.ofIterable`, and
so on.

`HashSet` and `HashMap` are implemented using the
[HAMT algorithm](http://en.wikipedia.org/wiki/Hash_array_mapped_trie), through a
copy of the hamt_plus library kept in `src/internal/hamt-plus`. `Vector` is
implemented through a
[bit-mapped vector trie](http://hypirion.com/musings/understanding-persistent-vector-pt-1)
and concretely the [list library](https://github.com/funkia/list/), as of 0.7.7.
In addition, the library is written in idiomatic JavaScript style, with loops
instead of recursion, so the performance should be good
([see benchmarks here comparing to immutable.js and more](https://github.com/emmanueltouzery/prelude-ts/wiki/Benchmarks)).
`@3fv/guard` and `list` are the only dependencies of prelude-ts.

## Set, Map and equality

JavaScript doesn't have structural equality, except for primitive types. So
`1 === 1` is true, but `[1] === [1]` is not, and neither is `{a:1} === {a:1}`.
This poses problems for collections, because if you have a `Set`, you don't want
duplicate elements because of this limited definition of equality.

For that reason, prelude-ts encourages you to define for your non-primitive
types methods `equals(other: any): boolean` and `hashCode(): number` (the same
methods that
[immutable.js uses](https://immutable-js.github.io/immutable-js/docs/#/ValueObject)).
With these methods, structural equality is achievable, and indeed
`Vector.of(1,2,3).equals(Vector.of(1,2,3))` is `true`. However this can only
work if the values you put in collections have themselves properly defined
equality
([see how prelude-ts can help](https://github.com/emmanueltouzery/prelude-ts/wiki/Equality)).
If these values don't have structural equality, then we can get no better than
`===` behavior.

prelude-ts attempts to assist the programmer with this; it tries to encourage
the developer to do the right thing. It'll refuse types without obviously
properly defined equality in Sets and in Maps keys, so `HashSet.of([1])`, or
`Vector.of([1]).equals(Vector.of([2]))` will not compile. For both of these, you
get (a longer version of) this message:

    Type 'number[]' is not assignable to type 'HasEquals'.
      Property 'equals' is missing in type 'number[]'.

See the
[User Guide](https://github.com/emmanueltouzery/prelude-ts/wiki/Prelude%E2%88%92ts-user-guide#equality)
for more details.

## Install

```sh
pnpm add @3fv/prelude-ts
```

The package ships ES modules and CommonJS with declarations, and is built for
ES2022. Everything is exported from the root, `@3fv/prelude-ts`:

```ts
import { Option, Vector } from "@3fv/prelude-ts"
```

Each module is also reachable by its path (`@3fv/prelude-ts/Seq`,
`@3fv/prelude-ts/Collection`), which is where the abstract types the root leaves
out live. The `chromeDevToolFormatters` module registers
[Chrome custom formatters](http://bit.ly/object-formatters) for prelude-ts
values when imported in a browser.

## API

| Area        | Exports                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Values      | `Option` (`Some`, `None`), `Either` (`Left`, `Right`), `Lazy`, `Future`, `Tuple2`                       |
| Collections | `Vector`, `LinkedList` (`ConsLinkedList`, `EmptyLinkedList`), `Stream`, `HashMap`, `HashSet`            |
| Functions   | `Function0` to `Function5`, `Predicate`, `constTrue`, `constFalse`, `typeGuard`, `instanceOf`, `typeOf` |
| Equality    | `areEqual`, `fieldsHashCode`, `hasEquals`, `HasEquals`, `WithEquality`, `Value`                         |
| Ordering    | `ToOrderable`, `Ordering`, `DescendingOrderable`                                                        |

Run `pnpm run docs` to build the API reference.

## Wishlist and upcoming features

- CharSeq, a string wrapper?
- Non-empty vector? (already have
  [non-empty linkedlist](http://emmanueltouzery.github.io/prelude.ts/latest/apidoc/classes/linkedlist.conslinkedlist.html))
- Make use of trampolining or a similar technique in `Stream` to avoid stack
  overflow exceptions on very large streams
- More functions on existing classes

## Out of scope for prelude-ts

- Free monads
- Monad transformers
- Effect tracking
- Higher-kinded types simulation

I think these concepts are not expressible in a good enough manner in a language
such as TypeScript.

## Alternatives and Influences

- [monet.js](https://monet.github.io/monet.js/) -- only has the `List` and
  `Option` collections, implemented in functional-style ES5. The implementation,
  using recursion, means its list type is noticeably slower than prelude-ts's.
- [immutable.js](https://immutable-js.github.io/immutable-js/) -- doesn't have
  the `Option` concept; the types can be clunky.
- [sanctuary](https://github.com/sanctuary-js/sanctuary) offers global functions
  like `S.filter(S.where(...))` while prelude-ts prefers a fluent-API style like
  `list.filter(..).sortBy(...)`. Also, sanctuary doesn't offer sets and maps. On
  the other hand, sanctuary has some JS runtime type system support, which
  prelude-ts doesn't have.
- [ramdajs](http://ramdajs.com/) offers global functions like
  `R.filter(R.where(...))` while prelude-ts prefers a fluent-API style like
  `list.filter(..).sortBy(...)`. Also, ramda doesn't offer sets and maps. Ramda
  also uses currying a lot out of the box, which may not be intuitive to a
  number of developers. In prelude,
  [currying](http://emmanueltouzery.github.io/prelude.ts/latest/apidoc/interfaces/function.function2.html#curried)
  &
  [partial application](http://emmanueltouzery.github.io/prelude.ts/latest/apidoc/interfaces/function.function2.html#apply1)
  are opt-in.
- [lodash](https://lodash.com) also has global functions, and many functions
  mutate the collections.
- [vavr](http://www.vavr.io/) -- it's a Java library, but it's the main
  inspiration for prelude-ts. Note that vavr is inspired by the Scala library,
  so prelude-ts also is, transitively.

## Layout

| Path                           | Contents                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `src/`                         | The sources; `src/index.ts` is the root entry point                           |
| `src/internal/hamt-plus/`      | The hash array mapped trie behind `HashMap` and `HashSet`                     |
| `tests/`                       | Jest tests, which import the package by name                                  |
| `tests/generated/` (ignored)   | Tests generated from the code samples of the API documentation                |
| `benchmarks/`                  | Benchmarks against immutable.js, hamt and list                                |
| `scripts/generators/`          | The generator of the API documentation tests                                  |
| `lib/cjs`, `lib/esm` (ignored) | The build: CommonJS and ES modules with declarations                          |
| `build/` (ignored)             | Build info, benchmark output (`build/benchmarks`), API docs (`build/docs`)    |
| `scripts/`                     | Build, clean, generate, the lockfile check and this repository's ESLint rules |

`STYLE.md` is the code style, and `AGENTS.md` describes the repository for
contributors and coding agents, including every command.

## Commands

[pnpm](https://pnpm.io) is the package manager, at the version pinned by the
`packageManager` field of `package.json`.

| Command              | What it does                                                              |
| -------------------- | ------------------------------------------------------------------------- |
| `pnpm build`         | Compiles `src/` to `lib/cjs` and `lib/esm`                                |
| `pnpm test`          | Cleans, builds, generates the API documentation tests and runs all tests  |
| `pnpm test:coverage` | The same, with the 100% coverage threshold on the unit tests              |
| `pnpm lint`          | ESLint, including this repository's own rules                             |
| `pnpm format`        | Prettier, writing                                                         |
| `pnpm run docs`      | Builds the API reference with typedoc into `build/docs`                   |
| `pnpm benchmarks`    | Builds, compiles `benchmarks/` into `build/benchmarks` and runs them      |
| `pnpm check`         | Everything CI runs: format, lint, build, generate, typecheck and coverage |
| `pnpm dev`           | Rebuilds and reruns the tests on change                                   |

`docs` is also a built-in pnpm command, so it is run as `pnpm run docs`.

`pnpm install` installs a [husky](https://typicode.github.io/husky/) pre-commit
hook (`.husky/pre-commit`) that runs `lockfile:verify`, `lint` and `test`, and
ends the commit at the first failure. `lockfile:verify` is the gate `pnpm check`
does not run: it reads the **staged** lockfile, so a `link:` or `file:`
reference to a local checkout cannot reach a commit. Pass `--no-verify` to skip
the hook once.

The link checks in `tests/network` fetch the pages the documentation links to
and need network access.

## Releasing

Releases run in GitHub Actions (`.github/workflows/release.yml`). `pnpm release`
starts a patch release; `pnpm release:minor` and `pnpm release:major` start the
others. The same is available as
`gh workflow run release.yml --ref master -f bump=<patch|minor|major>`, adding
`-f dist-tag=<tag>` to publish under a tag other than `latest`.

1. The version job installs from the lockfile, checks that the lockfile holds no
   link outside the repository, runs `pnpm check`, then bumps the version,
   commits, tags `vX.Y.Z` and pushes to `master`.
2. The publish job checks out that tag, builds it and runs `npm publish` through
   npm trusted publishing, so no npm token or two-factor prompt is involved. If
   it fails, re-run that job alone: it publishes the same tag.

Trusted publishing needs a one-time registration of the workflow on npm:

    npm trust github @3fv/prelude-ts --repo 3fv/prelude-ts --file release.yml --allow-publish
