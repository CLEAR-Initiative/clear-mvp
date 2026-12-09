const TTL_MS = 6 * 60 * 60 * 1000;

const entries = new Map<string, { expiresAt: number; promise: Promise<unknown> }>();

export function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && hit.expiresAt > now) return hit.promise as Promise<T>;

  const promise = load();
  const entry = { expiresAt: now + TTL_MS, promise };
  entries.set(key, entry);
  promise.catch(() => {
    if (entries.get(key) === entry) entries.delete(key);
  });
  return promise;
}
