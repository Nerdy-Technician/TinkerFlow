const finished = new Set(["succeeded", "failed", "cancelled", "stopped"]);

export function formResultMessage(status: string, responseBody: string | null): { pending: boolean; message: string } {
  if (!finished.has(status)) return { pending: true, message: "" };
  const fromBody = messageFromBody(responseBody);
  if (fromBody) return { pending: false, message: fromBody };
  if (status === "succeeded") return { pending: false, message: "Finished." };
  return { pending: false, message: "The workflow did not finish." };
}

function messageFromBody(body: string | null): string | null {
  const trimmed = body?.trim() ?? "";
  if (!trimmed) return null;
  try {
    const json = JSON.parse(trimmed) as unknown;
    if (typeof json === "string" && json.trim()) return json.trim().slice(0, 500);
    if (json && typeof json === "object") {
      const record = json as Record<string, unknown>;
      if (typeof record.message === "string" && record.message.trim()) return record.message.trim().slice(0, 500);
      if (typeof record.text === "string" && record.text.trim()) return record.text.trim().slice(0, 500);
    }
  } catch {
    return trimmed.slice(0, 500);
  }
  return trimmed.slice(0, 500);
}
