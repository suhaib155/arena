import type { ErrorRequestHandler } from "express";

export type ErrorLog = (line: string) => void;

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;
const SAFE_CODE = /^[A-Za-z0-9_.-]{1,40}$/;
const MAX_FRAMES = 8;

function stackFrames(stack: unknown): string[] | undefined {
  if (typeof stack !== "string") return undefined;
  const frames = stack.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("at ")).slice(0, MAX_FRAMES);
  return frames.length > 0 ? frames : undefined;
}

/**
 * The API's central error handler. Every error that reaches it is answered
 * with a fixed code and, when it is an unhandled one (status 500 or above),
 * logged as one JSON line: time, request id, method, route template, status,
 * error name, error code and stack frames. The error message is never logged,
 * because driver and library messages can embed request values; the stack
 * keeps only its "at" frames for the same reason. Nothing else about the
 * request is read: no body, headers, query string, cookies, route parameter
 * values or address. The request id is taken only from the host's
 * x-request-id header and only when it is plain text.
 */
export function createErrorHandler(log: ErrorLog = (line) => { process.stderr.write(`${line}\n`); }): ErrorRequestHandler {
  return (error, req, res, _next) => {
    const status = error?.type === "entity.too.large" ? 413 : error?.type === "entity.parse.failed" || error?.type === "entity.verify.failed" ? 400 : 500;
    if (status >= 500) {
      const header = req.headers?.["x-request-id"];
      const requestId = typeof header === "string" && SAFE_REQUEST_ID.test(header) ? header : undefined;
      const routePath = typeof req.route?.path === "string" ? req.route.path : undefined;
      const route = routePath ? `${req.baseUrl ?? ""}${routePath}` : "unmatched";
      const code = typeof error?.code === "string" && SAFE_CODE.test(error.code) ? error.code : undefined;
      try {
        log(JSON.stringify({
          time: new Date().toISOString(),
          level: "error",
          event: "unhandled_error",
          requestId,
          method: req.method,
          route,
          status,
          errorName: typeof error?.name === "string" ? error.name : typeof error,
          code,
          stack: stackFrames(error?.stack),
        }));
      } catch {
        // Logging must never change the response.
      }
    }
    res.status(status).json({ error: status === 413 ? "payload_too_large" : status === 400 ? "invalid_request" : "internal_error" });
  };
}
