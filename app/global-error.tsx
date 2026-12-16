"use client";
import ErrorScreen from "./ErrorScreen";
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="ru"><body style={{ margin: 0 }}><ErrorScreen code="500" onRetry={reset} digest={error.digest} /></body></html>;
}
