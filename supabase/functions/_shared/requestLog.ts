// Rate-limit bookkeeping. A request is recorded before the work starts (so
// parallel requests cannot slip past the daily limit) and removed again if the
// work fails, so only successful requests count against a visitor's limit.
export interface RequestLog {
  // Records the request and returns the row id, or null if it could not be recorded.
  record(): Promise<string | null>
  remove(id: string): Promise<void>
}

export async function countOnSuccess<T>(log: RequestLog, work: () => Promise<T>): Promise<T> {
  const id = await log.record()
  try {
    return await work()
  } catch (error) {
    if (id) await log.remove(id).catch(() => {})
    throw error
  }
}
