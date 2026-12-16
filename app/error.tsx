"use client";
import ErrorScreen from "./ErrorScreen";
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen code="500" onRetry={reset} digest={error.digest} />;
}
