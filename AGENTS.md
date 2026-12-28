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

| Path          | Contents                                                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`        | Hand-written sources. `index.ts` is the barrel; `exports` publishes the root and `./*`.                                                                               |
| `benchmarks/` | Benchmarks against immutable.js, hamt and list; compiled by `tsconfig.benchmarks.json` into `build/benchmarks`.                                                       |
| `tests/`      | Tests, named `<Subject>.test.ts`, importing the package by name. Subfolders: `helpers/`, `fixtures/`, `generated/` (untracked), `lint/` (lint-rule tests).            |
| `scripts/`    | `build.mjs`, `clean.mjs`, `generate.mjs`, `check-lockfile-links.mjs`, `generators/` (the API documentation test generator), `lint/` (this repository's ESLint rules). |
| `lib/`        | Build output: `lib/cjs` and `lib/esm`. Never edited, never imported by sources.                                                                                       |
| `build/`      | tsbuildinfo, benchmark output and API docs (`build/docs`).                                                                                                            |
| `coverage/`   | Coverage reports.                                                                                                                                                     |

Generated files never live under `src/`.

## Commands

| Script                    | What it does                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`              | Builds `lib/cjs` and `lib/esm`.                                                                                              |
| `pnpm build:watch`        | Rebuilds on change.                                                                                                          |
| `pnpm clean`              | Removes build output and coverage.                                                                                           |
| `pnpm generate`           | Produces the generated tests in `tests/generated/`.                                                                          |
| `pnpm typecheck`          | Type-checks the sources and the tests.                                                                                       |
| `pnpm lint`               | ESLint with zero warnings allowed.                                                                                           |
| `pnpm lint:fix`           | ESLint with autofix.                                                                                                         |
| `pnpm format`             | Prettier write.                                                                                                              |
| `pnpm format:check`       | Prettier check.                                                                                                              |
| `pnpm test`               | Clean, build, generate, then run all Jest projects.                                                                          |
| `pnpm test:jest`          | Runs Jest against the existing build.                                                                                        |
| `pnpm test:coverage`      | Clean, build, generate, then unit coverage and the other projects.                                                           |
| `pnpm test:jest:coverage` | Unit project with the 100% coverage thresholds.                                                                              |
| `pnpm test:jest:other`    | The `esm` and `lint` Jest projects.                                                                                          |
| `pnpm test:watch`         | Jest watch mode.                                                                                                             |
| `pnpm dev`                | Build watch and test watch together.                                                                                         |
| `pnpm lockfile:verify`    | Fails when the lockfile holds a link outside the repository.                                                                 |
| `pnpm check`              | The full gate: format, lint, build, generate, typecheck and coverage.                                                        |
| `pnpm run docs`           | Builds the API reference with typedoc (`typedoc.json`) into `build/docs`. `docs` is also a pnpm built-in, so it needs `run`. |
| `pnpm benchmarks`         | Builds, compiles `benchmarks/` and runs the benchmarks.                                                                      |
| `pnpm release`            | Dispatches the release workflow with a patch bump.                                                                           |
| `pnpm release:minor`      | Dispatches the release workflow with a minor bump.                                                                           |
| `pnpm release:major`      | Dispatches the release workflow with a major bump.                                                                           |

## Conventions

[STYLE.md](STYLE.md) is binding here. Lint (`pnpm lint`) and format
(`pnpm format:check`) run with zero warnings. Coverage is 100% of statements,
branches, functions and lines, with no coverage-ignore comments. Tests import
the package by its name, never `src/`.

The other `@3fv` libraries aim to read the same way, so a change worth making
here is usually worth carrying across — by hand, when you decide to. This
repository owns its own copy of everything; nothing hash-checks, pins or syncs
it.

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

## Lockfiles

`.pnpmfile.cjs` is the whole of it. It reads the directories one level above
this one, and any dependency whose name matches a `package.json` found there
becomes `link:<that directory>`. It knows no package names: whatever is checked
out beside this repository is what a local install builds against.

Those `link:` specifiers reach `pnpm-lock.yaml` too, and a lockfile naming a
path on one machine installs nowhere else, so the committed lockfile must not
carry one. `pnpm lockfile:verify` reads the **staged** lockfile and fails when
it does; the husky pre-commit hook runs it, so a commit cannot take one.

Write the lockfile for a commit with `SKIP_LOCAL=1`, which leaves every
dependency alone:

    SKIP_LOCAL=1 pnpm install --lockfile-only --force

Use that, never `--ignore-pnpmfile`. The hook still runs under `SKIP_LOCAL`, so
pnpm still records this file's checksum in the lockfile; `--ignore-pnpmfile`
drops the field and `pnpm install --frozen-lockfile` then fails with
`ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`. A plain `pnpm install` afterwards puts the
links back.

## Releasing

`pnpm release` (patch), `pnpm release:minor` and `pnpm release:major` dispatch
the release workflow (`.github/workflows/release.yml`). The workflow runs
`pnpm check` before it bumps the version. A breaking change needs a major bump
(in `0.x`, a minor bump) and a `CHANGELOG.md` entry with migration guidance.
