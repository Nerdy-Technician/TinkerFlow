export type Limiter = {
  limit: number;
  hit: (bucket: string) => Promise<{ allowed: boolean; hits: number }>;
  clear: (bucket: string) => Promise<void>;
  onLocked: (login: string) => Promise<void>;
};

export class LockedError extends Error {
  constructor() {
    super("locked");
  }
}

// Every attempt counts before the password is checked, so parallel guesses
// can't slip past. Only a fully successful sign-in, including the two-factor
// code, clears the count.
export async function withLockout<T>(login: string, limiter: Limiter, attempt: () => Promise<T | null>): Promise<T | null> {
  const bucket = `login:${login}`;
  const counted = await limiter.hit(bucket);
  if (!counted.allowed) {
    if (counted.hits === limiter.limit + 1) await limiter.onLocked(login);
    throw new LockedError();
  }
  const result = await attempt();
  if (result) await limiter.clear(bucket);
  return result;
}
