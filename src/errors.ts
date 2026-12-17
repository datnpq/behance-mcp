/** Stable, machine-readable failure reasons. Tools surface `code` to the model so it can react sensibly. */
export type BehanceErrorCode =
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'BLOCKED'
  | 'RATE_LIMITED'
  | 'ROBOTS_DISALLOWED'
  | 'LOGIN_REQUIRED'
  | 'PARSE_ERROR'
  | 'NETWORK'
  | 'UPSTREAM'

export class BehanceError extends Error {
  readonly code: BehanceErrorCode
  /** A short, actionable suggestion for the caller (model or human). */
  readonly hint?: string
  readonly status?: number

  constructor(code: BehanceErrorCode, message: string, opts: { hint?: string; status?: number; cause?: unknown } = {}) {
    super(message, opts.cause === undefined ? undefined : { cause: opts.cause })
    this.name = 'BehanceError'
    this.code = code
    this.hint = opts.hint
    this.status = opts.status
  }
}
