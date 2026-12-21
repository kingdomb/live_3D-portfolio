import { assertEquals, assertMatch } from "std/testing/asserts.ts"
import Anthropic from "@anthropic-ai/sdk"
import { describeError, UserFacingError } from "./errors.ts"

const apiError = (status: number, message: string) =>
  Anthropic.APIError.generate(status, { type: "error", error: { type: "x", message } }, message, new Headers())

Deno.test("a retired model is explained in plain words and never leaks the provider's JSON", () => {
  const raw = 'model: claude-sonnet-4-5-20250929 was not found. It was retired on 2026-11-30.'
  const d = describeError(apiError(404, raw))
  assertEquals(d.code, "model_unavailable")
  assertEquals(d.status, 503)
  assertMatch(d.message, /AI model/)
  assertMatch(d.message, /contact/i)
  assertEquals(/claude-sonnet|not_found|\{|request_id/.test(d.message), false)
})

Deno.test("a bad or missing API key is a configuration problem for the site owner", () => {
  assertEquals(describeError(apiError(401, "invalid x-api-key")).code, "service_misconfigured")
  assertEquals(describeError(apiError(403, "forbidden")).code, "service_misconfigured")
})

Deno.test("provider rate limits, overload and outages ask the visitor to retry shortly", () => {
  for (const status of [429, 500, 529]) {
    const d = describeError(apiError(status, "overloaded"))
    assertEquals(d.code, "service_busy")
    assertEquals(d.status, 503)
    assertMatch(d.message, /try again/i)
  }
  assertEquals(describeError(new Anthropic.APIConnectionError({ message: "socket hang up" })).code, "service_busy")
})

Deno.test("a UserFacingError keeps its own message, status and code", () => {
  const d = describeError(new UserFacingError("Daily analysis limit reached (3/day). Please try again tomorrow.", 429, "rate_limited"))
  assertEquals(d, { message: "Daily analysis limit reached (3/day). Please try again tomorrow.", status: 429, code: "rate_limited" })
})

Deno.test("anything unexpected gets a generic message, not the internal one", () => {
  const d = describeError(new TypeError("Cannot read properties of undefined (reading 'text')"))
  assertEquals(d.code, "internal_error")
  assertEquals(d.status, 500)
  assertEquals(/undefined|reading/.test(d.message), false)
})
