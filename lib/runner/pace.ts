const nextSlot = new Map<string, number>();

export async function pace(id: string, perSecond: number) {
  if (!id || !Number.isFinite(perSecond) || perSecond <= 0) return;
  const gap = 1000 / perSecond;
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(id) ?? 0);
  nextSlot.set(id, slot + gap);
  const wait = slot - now;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}
