import { describe, expect, it } from "vitest";
import { postWebhook } from "./webhook";

function fakeFetch(status = 204) {
  const calls: { url: string; body: string; headers: Record<string, string> }[] = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: String(init?.body ?? ""),
      headers: init?.headers as Record<string, string>,
    });
    return new Response(null, { status });
  }) as typeof fetch;
  return { fetchImpl, calls };
}

describe("postWebhook", () => {
  it("posts Discord content and Slack text", async () => {
    const discord = fakeFetch();
    await postWebhook("discord", "https://discord.com/api/webhooks/1/secret", { title: "Down", text: "Sonarr" }, discord.fetchImpl);
    expect(JSON.parse(discord.calls[0]!.body)).toEqual({ content: "**Down**\nSonarr" });

    const slack = fakeFetch();
    await postWebhook("slack", "https://hooks.slack.com/services/T/B/x", { title: "", text: "Hi" }, slack.fetchImpl);
    expect(JSON.parse(slack.calls[0]!.body)).toEqual({ text: "Hi" });
  });

  it("strips Telegram and Pushover secrets out of the request URL", async () => {
    const telegram = fakeFetch();
    await postWebhook("telegram", "https://api.telegram.org/bot123:abc/sendMessage?chat_id=42", { title: "Hi", text: "There" }, telegram.fetchImpl);
    expect(telegram.calls[0]!.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(JSON.parse(telegram.calls[0]!.body)).toMatchObject({ chat_id: "42", text: "Hi\nThere" });

    const pushover = fakeFetch();
    await postWebhook("pushover", "https://api.pushover.net/1/messages.json?token=app&user=user", { title: "Hi", text: "There" }, pushover.fetchImpl);
    expect(pushover.calls[0]!.url).not.toContain("token=");
    expect(pushover.calls[0]!.body).toContain("token=app");
    expect(pushover.calls[0]!.body).toContain("user=user");
  });

  it("rejects a non-2xx answer", async () => {
    const failed = fakeFetch(400);
    await expect(postWebhook("other-webhook", "https://example.com/hook", { title: "", text: "x" }, failed.fetchImpl)).rejects.toThrow(/HTTP 400/);
  });
});
