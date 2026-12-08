export async function sendFailureChannel(kind: string, url: string, text: string) {
  if (!url) return;
  if (kind === "ntfy") {
    await fetch(url, { method: "POST", body: text, headers: { Title: "TinkerFlow run failed", "Content-Type": "text/plain" } });
    return;
  }
  if (kind === "gotify") {
    const endpoint = new URL(url);
    const token = endpoint.searchParams.get("token") ?? "";
    endpoint.searchParams.delete("token");
    await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", "X-Gotify-Key": token }, body: JSON.stringify({ title: "TinkerFlow run failed", message: text }) });
    return;
  }
  if (kind === "discord") {
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: text.slice(0, 1900) }) });
    return;
  }
  await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "run.failed", text }) });
}
