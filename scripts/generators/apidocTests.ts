import {
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  rmSync
} from "node:fs"
import { join } from "node:path"
import { Vector, Option, Function2 } from "@3fv/prelude-ts"
import ts from "typescript"

/**
 * The generated tests are git-ignored and live outside `src/`; the `unit`
 * Jest project runs them.
 */
const APIDOC_TESTS_DIR = join("tests", "generated", "apidoc")

/**
 * In this little script we extract source code from the apidoc comments
 * all over the source of prelude-ts, generate for each source file which
 * has apidoc comments containing source code samples a special apidoc-*.ts
 * test file.
 *
 * The apidoc comments must have the source indented by 4 characters, and
 * apidoc comments can specify an expected result for an expression using
 * "=>".
 */

function getCodeSamples(commentText: string): Vector<string> {
  const closedOpen = Vector.ofIterable(commentText.split("\n"))
    .map(str => str.trim())
    .takeWhile(str => str.indexOf("@param") < 0) // don't consider anything after @param
    .foldLeft(
      { closed: Vector.empty<string>(), open: Option.none<string>() },
      (sofar, cur) => {
        // we want to merge consecutive lines of code. a single comment may
        // contain multiple blocks of code, separated by normal text
        // => group the blocks of code together, skip the rest.
        const isCode = cur.startsWith("*    ")
        if (!isCode && sofar.open.isSome()) {
          // this line is not code but we have an open piece of code
          // => close the open piece of code
          return {
            closed: sofar.closed.append(sofar.open.get()),
            open: Option.none<string>()
          }
        }
        if (!isCode) {
          // this line is not code, no open piece of code
          // => nothing to do
          return sofar
        }
        const lineCode = cur.replace(/^\*\s\s\s\s/, "")
        if (sofar.open.isSome()) {
          // this is code, and we have an open piece
          // => append to it
          return {
            closed: sofar.closed,
            open: Option.of(sofar.open.get() + "\n" + lineCode)
          }
        }
        // this is code, no open piece => create a new piece
        return { closed: sofar.closed, open: Option.of(lineCode) }
      }
    )
  return closedOpen.closed.appendAll(closedOpen.open.toVector())
}

/** A code sample found in a doc comment. */
interface SampleInfo {
  /** The name of the declaration the comment documents. */
  identifier: string
  /** The sample's code. */
  code: string
  /** The sample's expected result, when its last line gives one. */
  expectedResult?: string
}

/** The code samples of the doc comments `scanner` reads, each tied to the declaration after its comment. */
function getCommentsInlineCode(scanner: ts.Scanner): Vector<SampleInfo> {
  let token = scanner.scan()
  let codeSamples = Vector.empty<SampleInfo>()
  let curCodeSample = Vector.empty<string>()
  // the scanner does not follow template literals on its own: after the
  // `}` which closes a substitution, it must be told to rescan the template
  let openTemplates = 0
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (token === ts.SyntaxKind.TemplateHead) {
      openTemplates++
    }
    if (token === ts.SyntaxKind.CloseBraceToken && openTemplates > 0) {
      token = scanner.reScanTemplateToken(false)
      if (token === ts.SyntaxKind.TemplateTail) {
        openTemplates--
      }
    }
    if (!curCodeSample.isEmpty() && token === ts.SyntaxKind.Identifier) {
      codeSamples = codeSamples.appendAll(
        curCodeSample.map(
          Function2.of(getCodeSampleInfo).apply1(scanner.getTokenText())
        )
      )
      curCodeSample = Vector.empty<string>()
    }
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia ||
      token === ts.SyntaxKind.JSDocComment
    ) {
      // a marker comment between the doc comment and its declaration
      // has no samples and must not discard the ones already found
      const samples = getCodeSamples(scanner.getTokenText())
      curCodeSample = samples.isEmpty() ? curCodeSample : samples
    }
    token = scanner.scan()
  }
  return codeSamples
}

/** The sample information of one code sample of the declaration `identifier`. */
function getCodeSampleInfo(identifier: string, codeSample: string): SampleInfo {
  const lines = Vector.ofIterable(codeSample.split("\n"))
  if (!lines.last().getOrThrow().trim().startsWith("=>")) {
    return {
      identifier,
      code: codeSample
    }
  }
  return {
    identifier,
    code: lines.init().mkString("\n"),
    expectedResult: lines
      .last()
      .getOrThrow()
      .replace(/^\s*=>\s*/, "")
  }
}

/** `code` with its last expression stored in the variable `xvar`. */
function storeInVariable(code: string) {
  if (code.replace(/[^;]/g, "").length <= 1) {
    // only one ";" or less => single line.
    return code.length > 1 ? "const xvar = " + code : ""
  }
  // assuming several lines
  // we rely on indentation to find out where to insert
  // the const xvar = ...
  //
  // for instance...
  //
  // first LOC
  // xcx
  // blabla( <-- insert here: last line with same indentation as first LOC
  //    ...
  //    ...);
  // =>
  const lines = Vector.ofIterable(code.split("\n")),
    getIndent = (str: string) => str.replace(/[^\s].*$/, "").length,
    codeIndent = getIndent(lines.head().getOrThrow()),
    constExprLines =
      lines
        .reverse()
        .takeWhile(l => getIndent(l) > codeIndent)
        .length() + 1,
    [before, after] = lines.splitAt(lines.length() - constExprLines)
  return before.append(" const xvar = ").appendAll(after).mkString("\n")
}

/** The `describe` block that tests one sample of the file `fname`. */
function generateTestContents(fname: string, sampleInfo: SampleInfo) {
  const wrap = (x: string) => `describe("${fname} docstrings", () => { ${x} });`
  if (
    sampleInfo.expectedResult &&
    sampleInfo.expectedResult.startsWith("throws")
  ) {
    return wrap(`
            test("${sampleInfo.identifier}", () => {
                assert.throws(() => {
                    ${sampleInfo.code}
                });
            });
`)
  }
  if (sampleInfo.expectedResult) {
    return wrap(`
            test("${sampleInfo.identifier}", () => {
                resetMathRandom();
                ${storeInVariable(sampleInfo.code)};
                assert.ok(myEq(${sampleInfo.expectedResult}, xvar),
                    ${sampleInfo.expectedResult} + " !== " + xvar);
                Math.random = origMathRandom;
            });
`)
  }
  return wrap(`
            // no result to compare the output to, just make sure this compiles
            // and runs
            test("${sampleInfo.identifier}", async () => {
                ${sampleInfo.code}
            });
`)
}

/** The text of the test file for the samples of the file `fname`. */
function generateTestFileContents(
  fname: string,
  samplesInfo: Vector<SampleInfo>
) {
  return `
        import { describe, test } from "@jest/globals";
        import {
            Vector, Future,
            LinkedList, ConsLinkedList, EmptyLinkedList,
            HashSet, HashMap,
            Stream, EmptyStream, ConsStream,
            Function0, Function1, Function2, Function3, Function4, Function5,
            Predicate,
            Either, Left, Right,
            Option, Some, None,
            instanceOf, typeOf
        } from "@3fv/prelude-ts";
        import * as assert from 'assert';
        import * as fs from 'fs';

        function myEq(a:any, b:any): boolean {
             if (a === null && b === null) {
                 return true;
             }
             if ((a === null) !== (b === null)) {
                 return false;
             }
             if (a === undefined && b === undefined) {
                 return true;
             }
             if ((a === undefined) !== (b === undefined)) {
                 return false;
             }
             if ((<any>a).isSome && (<any>b).isSome &&
                     (<any>a).isSome() && (<any>b).isSome()) {
                 // workaround for Option<array> equality
                 // useful in HashMap tests
                 return myEq(a.getOrThrow(), b.getOrThrow());
             }
             if (a.toArray) {
                 // workaround for the zip test Vector.of([1,"a"]) equality
                 // real Vector returns false, compilation error otherwise
                 return myEq(a.toArray(), b.toArray());
             }
             if (a.equals) {
                 return a.equals(b);
             }
             if (Array.isArray(a)) {
                  if (a.length !== b.length) {
                       return false;
                  }
                  for (let i=0;i<a.length;i++) {
                      if (!myEq(a[i], b[i])) {
                          return false;
                      }
                  }
                  return true;
             }
             return JSON.stringify(a) === JSON.stringify(b);
        }

        // adding date support to myEq above isn't enough because I have Option<Date>
        // in one of the tests...
        (<any>Date.prototype).equals = function (other: Date) { return this.getTime() === other.getTime(); }

        const randomValues = [0.49884723907769635, 0.3226548779864311];
        let randomIndex = 0;
        const origMathRandom = Math.random;
        const mockMathRandom = () => randomValues[(randomIndex++) % randomValues.length];
        function resetMathRandom() {
             randomIndex = 0;
             Math.random = mockMathRandom;
        }

        ${samplesInfo
          .map(Function2.of(generateTestContents).apply1(fname))
          .mkString("\n")}
    `
}

/** Writes the test file for the samples of the source file `filepath`, if it has any. */
function generateTestCommentsFile(filepath: string, fname: string): void {
  const fileContents = readFileSync(filepath).toString(),
    scanner = ts.createScanner(
      ts.ScriptTarget.ES2016,
      false,
      ts.LanguageVariant.Standard,
      fileContents
    ),
    codeSamples = getCommentsInlineCode(scanner)
  if (codeSamples.isEmpty()) {
    // nothing to do
    return
  }
  const outputContents = generateTestFileContents(fname, codeSamples)
  writeFileSync(
    join(APIDOC_TESTS_DIR, "apidoc-" + fname.replace(/\.ts$/, ".test.ts")),
    outputContents
  )
}

/** The `.ts` files under a folder, recursively, as paths relative to `root`. */
function listSources(root: string, folder = ""): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap(
    entry => {
      const relative = join(folder, entry.name)
      return entry.isDirectory()
        ? listSources(root, relative)
        : entry.name.endsWith(".ts")
          ? [relative]
          : []
    }
  )
}

/**
 * Writes one test file per source file holding apidoc code samples.
 */
function generateTestComments(): void {
  rmSync(APIDOC_TESTS_DIR, { recursive: true, force: true })
  mkdirSync(APIDOC_TESTS_DIR, { recursive: true })
  listSources("src").forEach(file =>
    generateTestCommentsFile(
      join("src", file),
      // The generated file is flat: path separators become dashes.
      file.replaceAll("/", "-")
    )
  )
}
generateTestComments()
