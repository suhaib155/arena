/**
 * Admin API errors. Coarse public codes only; the body never says more than
 * the code (plus, for "not_admin", the caller's own account id so an owner can
 * be set up). Anything that is not an AdminError becomes the app's generic 500.
 */
export type AdminErrorCode =
  | "admin_not_configured"
  | "invalid_request"
  | "unauthenticated"
  | "not_admin"
  | "forbidden"
  | "step_up_required"
  | "code_invalid"
  | "too_many_attempts"
  | "session_expired"
  | "not_found"
  | "conflict"
  | "last_owner";

const STATUS: Record<AdminErrorCode, number> = {
  admin_not_configured: 503,
  invalid_request: 400,
  unauthenticated: 401,
  not_admin: 403,
  forbidden: 403,
  step_up_required: 403,
  code_invalid: 401,
  too_many_attempts: 429,
  session_expired: 401,
  not_found: 404,
  conflict: 409,
  last_owner: 409,
};

export class AdminError extends Error {
  readonly status: number;
  constructor(readonly code: AdminErrorCode, readonly extra: Record<string, string> = {}) {
    super(code);
    this.status = STATUS[code];
  }
  toJSON() {
    return { error: { code: this.code, ...this.extra } };
  }
}

export function isAdminError(err: unknown): err is AdminError {
  return err instanceof AdminError;
}
