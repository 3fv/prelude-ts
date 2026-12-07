import { describe, test } from "@jest/globals"
import { readFileSync } from "fs"
import { Vector, Future } from "@3fv/prelude-ts"

// Sites such as Wikipedia reject requests without a User-Agent (403), and
// GitHub rate-limits bursts of page fetches (429), so every request names a
// generic client and 429 responses are retried after the advertised delay.
/** The client name every request carries. */
const USER_AGENT = "prelude-ts-doc-link-check",
  /** The most attempts one link gets when it answers 429. */
  MAX_ATTEMPTS = 6,
  /** The longest wait before a retry, in milliseconds. */
  MAX_RETRY_DELAY_MS = 30_000,
  /** The time limit of the whole link check, in milliseconds. */
  LINK_CHECK_TIMEOUT_MS = 600_000,
  /** Resolves after `ms` milliseconds. */
  // promise-primitive: a timer promise has no Future equivalent
  delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/** The body of the page at `url`, retrying while the site rate-limits. */
// console-primitive: the retry notice goes to the console of the test run
async function fetchURL(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      // external-value: the HTTP header name
      headers: { "User-Agent": USER_AGENT }
    })
    if (response.ok) {
      return await response.text()
    }
    if (response.status !== 429 || attempt >= MAX_ATTEMPTS) {
      throw new Error(`${url} answered ${response.status}`)
    }
    const retryAfterSeconds = Number(response.headers.get("retry-after")),
      retryDelayMs =
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : 2000 * attempt
    console.log(`Rate-limited on ${url}, retrying in ${retryDelayMs}ms...`)
    await delay(Math.min(retryDelayMs, MAX_RETRY_DELAY_MS))
  }
}

// www.npmjs.com answers every automated client with a Cloudflare challenge
// (403, `cf-mitigated: challenge`), so a package page link is verified through
// the registry document of the same package, which is 404 when it is gone.
/** The URL to request when checking `url`. */
function toCheckableURL(url: string): string {
  const npmPackage = url.match(
    /^https?:\/\/(?:www\.)?npmjs\.com\/package\/((?:@[^/]+\/)?[^/?#]+)/
  )
  return npmPackage ? `https://registry.npmjs.org/${npmPackage[1]}` : url
}

/** Checks every link of `text` that `urlFilter` accepts. */
// raw-null-guard: String.match gives null when nothing matches
function checkURLsInText(
  text: string,
  urlFilter: (url: string) => boolean
): Future<Vector<string>> {
  const matches = text.match(/https?:.+?(?=[\s)"'])/g)
  if (matches === null) {
    throw new Error("no URLs found in the text")
  }
  const urls = Vector.ofIterable(matches).filter(urlFilter)
  return Future.traverse(
    urls,
    url => {
      // console-primitive: the progress notice goes to the console of the test run
      console.log(`Checking ${url}...`)
      return Future.of(fetchURL(toCheckableURL(url)))
    },
    { maxConcurrent: 3 }
  )
}

describe("documentation links work", () => {
  test(
    "README.md",
    async () => {
      const contents = readFileSync("README.md").toString()
      await checkURLsInText(contents, _ => true)
    },
    LINK_CHECK_TIMEOUT_MS
  )
  test(
    "User Guide",
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    async () => {
      const userGuide = await fetchURL(
        "https://github.com/emmanueltouzery/prelude.ts/wiki/Prelude.ts-user-guide"
      )
      await checkURLsInText(
        userGuide,
        url => url.indexOf("emmanuel") >= 0 && !url.endsWith(".git")
      )
    },
    LINK_CHECK_TIMEOUT_MS
  )
  // jscpd:ignore-end
  test(
    "Equality Guide",
    // jscpd:ignore-start: the checks are parallel across independent collection types and share no code without hiding which type failed
    async () => {
      const userGuide = await fetchURL(
        "https://github.com/emmanueltouzery/prelude.ts/wiki/Equality"
      )
      await checkURLsInText(
        userGuide,
        url => url.indexOf("emmanuel") >= 0 && !url.endsWith(".git")
      )
    },
    LINK_CHECK_TIMEOUT_MS
  )
  // jscpd:ignore-end
})
