import { assertEquals, assertRejects } from "std/testing/asserts.ts"
import { countOnSuccess } from "./requestLog.ts"

const fakeLog = () => {
  const rows = new Set<string>()
  return {
    rows,
    record: () => { rows.add("row-1"); return Promise.resolve("row-1") },
    remove: (id: string) => { rows.delete(id); return Promise.resolve() },
  }
}

Deno.test("a successful request stays counted against the daily limit", async () => {
  const log = fakeLog()
  assertEquals(await countOnSuccess(log, () => Promise.resolve("ok")), "ok")
  assertEquals([...log.rows], ["row-1"])
})

Deno.test("a failed request is not counted, and the original error is rethrown", async () => {
  const log = fakeLog()
  await assertRejects(() => countOnSuccess(log, () => Promise.reject(new Error("model retired"))), Error, "model retired")
  assertEquals([...log.rows], [])
})

Deno.test("the request is counted before the work starts, so parallel requests cannot dodge the limit", async () => {
  const log = fakeLog()
  await countOnSuccess(log, () => { assertEquals(log.rows.size, 1); return Promise.resolve(null) })
})
