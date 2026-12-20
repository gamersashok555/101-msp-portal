// Limit stalled reads without replaying or interrupting data-changing requests.
export function createReadTimeoutFetch(timeoutMs = 12000, request: typeof fetch = (...args) => globalThis.fetch(...args)): typeof fetch {
  return (input, init) => {
    const original = typeof Request !== "undefined" && input instanceof Request ? input : undefined;
    const method = (init?.method ?? original?.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") return request(input, init);

    const callerSignal = init?.signal === undefined ? original?.signal : init.signal;
    // Older browsers retain their original network behavior rather than break.
    if (typeof AbortSignal.timeout !== "function" || (callerSignal && typeof AbortSignal.any !== "function")) {
      return request(input, init);
    }
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
    return request(input, { ...init, signal });
  };
}

export const fetchWithReadTimeout = createReadTimeoutFetch();
