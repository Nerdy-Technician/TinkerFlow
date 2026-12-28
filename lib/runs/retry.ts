// Whether a failed run gets another go, and how long to wait first. The wait doubles each attempt, up to an hour.
export function retryPlan(input: { attempt: number; retries: number; baseDelaySeconds: number }): { retry: false } | { retry: true; delaySeconds: number } {
  if (input.attempt > input.retries) return { retry: false };
  const base = Math.max(0, input.baseDelaySeconds);
  return { retry: true, delaySeconds: Math.min(3600, base * 2 ** (input.attempt - 1)) };
}
