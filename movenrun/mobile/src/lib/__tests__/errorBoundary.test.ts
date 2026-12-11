/**
 * The error boundary shows a fallback when a child throws while rendering, and
 * "Try again" renders the children again. No React renderer is installed, so
 * the class is driven directly: the same calls React makes, in the same order.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, type ReactNode } from "react";
import { ErrorBoundaryCore } from "../errorBoundaryCore";

(globalThis as { __DEV__?: boolean }).__DEV__ = false;

function mount(children: ReactNode, renderFallback: (reset: () => void) => ReactNode) {
  const boundary = new ErrorBoundaryCore({ children, renderFallback });
  // Stand in for React's state updates on the instance.
  boundary.setState = ((patch: object) => {
    boundary.state = { ...boundary.state, ...patch };
  }) as typeof boundary.setState;
  return boundary;
}

test("renders its children while nothing has failed", () => {
  const child = createElement("child");
  const b = mount(child, () => "fallback");
  assert.equal(b.render(), child);
});

test("a render error switches to the fallback, and nothing about the error reaches it", () => {
  const seen: unknown[] = [];
  const b = mount(createElement("child"), (reset) => {
    seen.push(reset);
    return "fallback";
  });
  b.state = ErrorBoundaryCore.getDerivedStateFromError();
  assert.equal(b.render(), "fallback");
  assert.equal(seen.length, 1);
  assert.equal(typeof seen[0], "function", "the fallback receives only a reset function");
});

test("Try again clears the failure and renders the children again", () => {
  const child = createElement("child");
  let reset: () => void = () => {};
  const b = mount(child, (r) => {
    reset = r;
    return "fallback";
  });
  b.state = ErrorBoundaryCore.getDerivedStateFromError();
  assert.equal(b.render(), "fallback");
  reset();
  assert.equal(b.render(), child);
});

test("the caught error is not logged outside development", () => {
  const original = console.error;
  const calls: unknown[][] = [];
  console.error = (...a: unknown[]) => void calls.push(a);
  try {
    mount(null, () => null).componentDidCatch(new Error("boom"));
  } finally {
    console.error = original;
  }
  assert.equal(calls.length, 0);
});
