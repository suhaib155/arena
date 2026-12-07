import type { ErrorRequestHandler } from "express";

export type ErrorLog = (line: string) => void;

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * The API's central error handler. Every error that reaches it is answered
 * with a fixed code and, when it is an unhandled one (status 500 or above),
 * logged as one JSON line: time, request id, method, path, status, error name,
 * message and stack. Nothing else about the request is read: no body,
 * headers, query string, cookies or address. The request id is taken only
 * from the host's x-request-id header and only when it is plain text.
 */
export function createErrorHandler(log: ErrorLog = (line) => { process.stderr.write(`${line}\n`); }): ErrorRequestHandler {
  return (error, req, res, _next) => {
    const status = error?.type === "entity.too.large" ? 413 : error?.type === "entity.parse.failed" ? 400 : 500;
    if (status >= 500) {
      const header = req.headers?.["x-request-id"];
      const requestId = typeof header === "string" && SAFE_REQUEST_ID.test(header) ? header : undefined;
      const path = String(req.originalUrl ?? req.url ?? "").split("?")[0];
      try {
        log(JSON.stringify({
          time: new Date().toISOString(),
          level: "error",
          event: "unhandled_error",
          requestId,
          method: req.method,
          path,
          status,
          errorName: typeof error?.name === "string" ? error.name : typeof error,
          message: String(error?.message ?? error),
          stack: typeof error?.stack === "string" ? error.stack : undefined,
        }));
      } catch {
        // Logging must never change the response.
      }
    }
    res.status(status).json({ error: status === 413 ? "payload_too_large" : status === 400 ? "invalid_request" : "internal_error" });
  };
}
