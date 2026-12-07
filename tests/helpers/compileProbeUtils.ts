import * as ts from "typescript"
import * as fs from "fs"
import * as path from "path"
import * as assert from "assert"
import { expect } from "@jest/globals"

/**
 * The path of the probes. Each probe lives in a folder of its own under the
 * git-ignored build/probes, inside the package root so that "@3fv/prelude-ts"
 * resolves to the built package through package.json "exports", but outside
 * lib/.
 */
const PROBES_PATH = path.join("build", "probes")

/** The folder name of a test: its full name, reduced to file-name characters. */
function probeFolderName(testName: string): string {
  return testName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")
}

/** The text of a compiler diagnostic message, following its chain to the first text. */
// any-boundary: the compiler's message chain links are typed loosely
function diagnosticMsgToString(
  diagMsg: string | ts.DiagnosticMessageChain
): string {
  if (typeof diagMsg === "string") {
    return diagMsg
  }
  let curMsg: ts.DiagnosticMessageChain | undefined = diagMsg
  while (curMsg) {
    if (typeof curMsg.messageText === "string") {
      return curMsg.messageText
    }
    curMsg = curMsg.next as any
  }
  return "found no error"
}

/** True when the compiler diagnostic message contains `contents`. */
function diagnosticMsgContains(
  diagMsg: string | ts.DiagnosticMessageChain,
  contents: string
): boolean {
  return diagnosticMsgToString(diagMsg).indexOf(contents) >= 0
}

/**
 * @hidden
 */
export function assertFailCompile(contents: string, expectedMsg: string): void {
  const probePath = path.join(
      PROBES_PATH,
      probeFolderName(expect.getState().currentTestName ?? "probe")
    ),
    // The unit and esm projects run the same tests in parallel processes.
    probeFile = path.join(probePath, `probe-${process.pid}.ts`)
  fs.mkdirSync(probePath, { recursive: true })
  fs.writeFileSync(
    probeFile,
    "import { HashSet, Stream, LinkedList, HashMap, Option, Either, Vector } from '@3fv/prelude-ts';" +
      contents
  )
  const tsProgram = ts.createProgram([probeFile], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.Node16,
      moduleResolution: ts.ModuleResolutionKind.Node16,
      noEmit: true,
      skipLibCheck: true,
      types: []
    }),
    allDiagnostics = ts.getPreEmitDiagnostics(tsProgram),
    allErrorsTxt = allDiagnostics
      .map(x => diagnosticMsgToString(x.messageText))
      .join(", "),
    // The probe can report diagnostics besides the expected one, so the check is
    // that the expected message is among them, not that it is the only one.
    isMatch =
      allDiagnostics.filter(d =>
        diagnosticMsgContains(d.messageText, expectedMsg)
      ).length > 0
  if (isMatch) {
    assert.ok(true)
    return fs.rmSync(probeFile)
  }
  assert.equal(allErrorsTxt, expectedMsg)
  fs.rmSync(probeFile)
}
