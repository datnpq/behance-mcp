export type Sleep = (ms: number) => Promise<void>

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Serialises work and keeps a minimum gap between the *start* of consecutive jobs.
 * One request at a time, never faster than `minIntervalMs`: the whole rate-limit policy in one place.
 */
export class Throttle {
  private tail: Promise<unknown> = Promise.resolve()
  private lastStart = -Infinity

  constructor(
    private readonly minIntervalMs: number,
    private readonly sleep: Sleep = realSleep,
    private readonly now: () => number = Date.now
  ) {}

  run<T>(job: () => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      const wait = this.lastStart + this.minIntervalMs - this.now()
      if (wait > 0) await this.sleep(wait)
      this.lastStart = this.now()
      return job()
    })
    // Keep the chain alive whether or not this job fails.
    this.tail = result.catch(() => undefined)
    return result
  }
}
