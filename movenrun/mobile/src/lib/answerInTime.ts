/**
 * An answer, or a stand-in when it takes too long.
 *
 * A phone can lose a request without ever reporting an error. One wait with one
 * end: nothing is asked again here, and an answer that comes later is ignored.
 */
export async function answerInTime<T>(asked: Promise<T>, limitMs: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(late), limitMs); });
  try { return await Promise.race([asked, limit]); } finally { clearTimeout(timer); }
}
