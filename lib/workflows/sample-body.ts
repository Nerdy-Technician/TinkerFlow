// The editor's "Sample input" becomes the trigger body for a manual run or a step test.
export function readSampleBody(value: unknown): unknown {
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
