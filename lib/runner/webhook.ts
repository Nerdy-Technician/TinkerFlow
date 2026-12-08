import { webhookPreset } from "../relays/catalog";

export async function postWebhook(
  kind: string,
  url: string,
  message: { title: string; text: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: number }> {
  const title = message.title.slice(0, 200);
  const text = message.text.slice(0, 4000);
  const format = webhookPreset(kind).format || kind;
  const endpoint = new URL(url);
  let target = url;
  let body: string;
  const headers: Record<string, string> = { "content-type": "application/json" };
  const titled = title ? `${title}\n${text}` : text;

  if (format === "discord") {
    body = JSON.stringify({ content: (title ? `**${title}**\n` : "") + text.slice(0, 1900) });
  } else if (format === "slack") {
    body = JSON.stringify({ text: title ? `*${title}*\n${text}` : text });
  } else if (format === "teams") {
    body = JSON.stringify({
      "@type": "MessageCard",
      "@context": "http://schema.org/extensions",
      summary: title || text.slice(0, 120),
      title: title || "TinkerFlow",
      text,
    });
  } else if (format === "ntfy") {
    headers["content-type"] = "text/plain";
    if (title) headers.Title = title;
    body = text;
  } else if (format === "gotify") {
    const token = endpoint.searchParams.get("token") ?? "";
    endpoint.searchParams.delete("token");
    target = endpoint.toString();
    if (token) headers["X-Gotify-Key"] = token;
    body = JSON.stringify({ title: title || "TinkerFlow", message: text });
  } else if (format === "telegram") {
    const chat = endpoint.searchParams.get("chat_id") ?? "";
    endpoint.searchParams.delete("chat_id");
    target = endpoint.toString();
    body = JSON.stringify({ chat_id: chat, text: titled });
  } else if (format === "pushover") {
    const token = endpoint.searchParams.get("token") ?? "";
    const user = endpoint.searchParams.get("user") ?? "";
    endpoint.searchParams.delete("token");
    endpoint.searchParams.delete("user");
    target = endpoint.toString();
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams({ token, user, title: title || "TinkerFlow", message: text }).toString();
  } else if (format === "pushbullet") {
    const token = endpoint.searchParams.get("token") ?? "";
    endpoint.searchParams.delete("token");
    target = endpoint.toString();
    if (token) headers["Access-Token"] = token;
    body = JSON.stringify({ type: "note", title: title || "TinkerFlow", body: text });
  } else if (format === "ifttt") {
    body = JSON.stringify({ value1: title, value2: text });
  } else if (format === "pagerduty") {
    const key = endpoint.searchParams.get("routing_key") ?? "";
    endpoint.searchParams.delete("routing_key");
    target = endpoint.toString();
    body = JSON.stringify({
      routing_key: key,
      event_action: "trigger",
      payload: { summary: (title || text).slice(0, 1024), source: "tinkerflow", severity: "info" },
    });
  } else if (format === "bark") {
    body = JSON.stringify({ title: title || "TinkerFlow", body: text });
  } else if (format === "feishu") {
    body = JSON.stringify({ msg_type: "text", content: { text: titled } });
  } else if (format === "wecom") {
    body = JSON.stringify({ msgtype: "text", text: { content: titled.slice(0, 2048) } });
  } else {
    body = JSON.stringify({ title, text });
  }

  const response = await fetchImpl(target, { method: "POST", headers, body });
  if (response.status < 200 || response.status >= 300) throw new Error(`Webhook answered HTTP ${response.status}`);
  return { status: response.status };
}
