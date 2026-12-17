/** Small in-memory TTL cache with least-recently-used eviction. */
export class TtlCache<V> {
  private readonly map = new Map<string, { value: V; expires: number }>()

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now
  ) {}

  get(key: string): V | undefined {
    const hit = this.map.get(key)
    if (!hit) return undefined
    if (hit.expires <= this.now()) {
      this.map.delete(key)
      return undefined
    }
    // Re-insert to mark as most recently used.
    this.map.delete(key)
    this.map.set(key, hit)
    return hit.value
  }

  set(key: string, value: V, ttlMs: number = this.ttlMs): void {
    if (ttlMs <= 0 || this.maxEntries <= 0) return
    this.map.delete(key)
    this.map.set(key, { value, expires: this.now() + ttlMs })
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value
      if (oldest === undefined) break
      this.map.delete(oldest)
    }
  }

  get size(): number {
    return this.map.size
  }
}
