# AGENTS.md — @3fv/prelude-ts

`@3fv/prelude-ts` is a TypeScript functional-programming library of immutable
collections and value types (`Option`, `Either`, `Vector`, `HashMap`, `HashSet`,
`LinkedList`, `Stream`, `Future`, `Lazy`, tuples and function helpers). It
depends on `@3fv/guard` and `list` (the HAMT it builds on is a copy kept in
`src/internal/hamt-plus`), and is consumed by the other `@3fv` libraries
(`@3fv/ditsy`, `@3fv/logger-proxy`, `@3fv/electron-utility-process-manager`) and
by applications.

**Layering.** A library never gains a runtime dependency on a library above it.
guard depends on `lodash`; deferred and prelude-ts depend on guard; ditsy,
logger-proxy and electron-utility-process-manager depend on guard, deferred and
prelude-ts. guard, deferred and prelude-ts never depend on dependents of
prelude-ts, on `ts-pattern` or on `@3fv/logger-proxy`.

## Layout

| Path          | Contents                                                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/`        | Hand-written sources. `index.ts` is the barrel; `exports` publishes the root and `./*`.                                                                                                                            |
| `benchmarks/` | Benchmarks against immutable.js, hamt and list; compiled by `tsconfig.benchmarks.json` into `build/benchmarks`.                                                                                                    |
| `tests/`      | Tests, named `<Subject>.test.ts`, importing the package by name. Subfolders: `helpers/`, `fixtures/`, `generated/` (untracked), `lint/` (lint-rule tests), `standard/` (conformance tests of the shared standard). |
| `scripts/`    | `build.mjs` (build), `generators/` (the API documentation test generator), `lint/` (custom ESLint rules), `standard/` (standard tooling: clean, generate, sync, verify, pack and api checks).                      |
| `lib/`        | Build output: `lib/cjs` and `lib/esm`. Never edited, never imported by sources.                                                                                                                                    |
| `build/`      | tsbuildinfo, pack output, API snapshot work files, benchmark output, API docs (`build/docs`).                                                                                                                      |
| `coverage/`   | Coverage reports.                                                                                                                                                                                                  |

Generated files never live under `src/`.

## Commands

| Script                          | What it does                                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                    | Builds `lib/cjs` and `lib/esm`.                                                                                              |
| `pnpm build:watch`              | Rebuilds on change.                                                                                                          |
| `pnpm clean`                    | Removes build output and coverage.                                                                                           |
| `pnpm generate`                 | Produces the generated tests in `tests/generated/`.                                                                          |
| `pnpm typecheck`                | Type-checks the sources and the tests.                                                                                       |
| `pnpm lint`                     | ESLint with zero warnings allowed.                                                                                           |
| `pnpm lint:fix`                 | ESLint with autofix.                                                                                                         |
| `pnpm format`                   | Prettier write.                                                                                                              |
| `pnpm format:check`             | Prettier check.                                                                                                              |
| `pnpm test`                     | Clean, build, generate, then run all Jest projects.                                                                          |
| `pnpm test:jest`                | Runs Jest against the existing build.                                                                                        |
| `pnpm test:coverage`            | Clean, build, generate, then unit coverage and the other projects.                                                           |
| `pnpm test:jest:coverage`       | Unit project with the 100% coverage thresholds.                                                                              |
| `pnpm test:jest:other`          | The `esm`, `lint` and `standard` Jest projects.                                                                              |
| `pnpm test:watch`               | Jest watch mode.                                                                                                             |
| `pnpm dev`                      | Build watch and test watch together.                                                                                         |
| `pnpm pack:check`               | Packs the tarball and verifies contents and type resolution for import and require.                                          |
| `pnpm api:snapshot`             | Writes the public API snapshot.                                                                                              |
| `pnpm api:check`                | Compares the public API with the committed snapshot.                                                                         |
| `pnpm lockfile:registry`        | Rewrites the lockfile against registry versions (no sibling links).                                                          |
| `pnpm lockfile:verify`          | Fails when the lockfile holds a link outside the repository.                                                                 |
| `pnpm standard:sync`            | Copies the shared standard files from the canonical repository.                                                              |
| `pnpm standard:verify`          | Hash-checks the shared standard files against the canonical set.                                                             |
| `pnpm standard:verify-siblings` | Checks that sibling checkouts carry identical standard files.                                                                |
| `pnpm check`                    | The full gate: format, lint, build, typecheck, coverage, pack, standard and API.                                             |
| `pnpm run docs`                 | Builds the API reference with typedoc (`typedoc.json`) into `build/docs`. `docs` is also a pnpm built-in, so it needs `run`. |
| `pnpm benchmarks`               | Builds, compiles `benchmarks/` and runs the benchmarks.                                                                      |
| `pnpm release`                  | Dispatches the release workflow with a patch bump.                                                                           |
| `pnpm release:minor`            | Dispatches the release workflow with a minor bump.                                                                           |
| `pnpm release:major`            | Dispatches the release workflow with a major bump.                                                                           |

## The standard

[STYLE.md](STYLE.md) is binding and identical in all six libraries. Lint
(`pnpm lint`) and format (`pnpm format:check`) run with zero warnings. Coverage
is 100% of statements, branches, functions and lines, with no coverage-ignore
comments. Tests import the package by its name, never `src/`. The shared
standard files (STYLE.md, lint rules, configurations, standard scripts) are
hash-checked by `pnpm standard:verify`; change them only in the canonical
repository and sync them with `pnpm standard:sync`, never in one library alone.

## What "done" means

`pnpm check` passes. Nothing less, and no step of it is skipped or bypassed.

## Dependency policy

- Every dependency is at its latest version.
- TypeScript is held at 6.0.x: typescript-eslint and typedoc do not support 7
  yet, and the lint rules use the TypeScript JS API.
- `pnpm-workspace.yaml` sets `minimumReleaseAge: 0`, and never
  `minimumReleaseAgeExclude`.
- Lockfiles are never edited by hand; pnpm writes them.
- Dev dependencies are not removed without the owner's direction.

## Linking and lockfiles

Sibling checkouts of the other `@3fv` libraries are linked automatically by
`.pnpmfile.cjs` (`LINK_SIBLING_PACKAGES` unset). `LINK_SIBLING_PACKAGES=0` uses
the registry versions instead; `LINK_SIBLING_PACKAGES=tarball` uses tarballs
packed from the siblings. A plain `pnpm install` keeps the versions the lockfile
already holds: pnpm sees an up-to-date lockfile and skips the link hook, so
switching modes takes `pnpm install --force`.

The committed lockfile holds no link outside the repository. Before committing:

1. `pnpm lockfile:registry`
2. stage the lockfile
3. `pnpm lockfile:verify`
4. commit
5. `pnpm install --force` to relink the siblings

## Releasing

`pnpm release` (patch), `pnpm release:minor` and `pnpm release:major` dispatch
the release workflow (`.github/workflows/release.yml`). The workflow runs
`pnpm check` before it bumps the version. A breaking change needs a major bump
(in `0.x`, a minor bump) and a `CHANGELOG.md` entry with migration guidance.
