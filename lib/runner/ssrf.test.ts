import { describe, expect, it } from "vitest";
import { RequestBlockedError, assertRequestAllowed } from "./ssrf";

const resolve = async (hostname: string) => {
  if (hostname === "desk.example.com") return "93.184.216.34";
  if (hostname === "evil.example") return "169.254.169.254";
  if (hostname === "intranet.example") return "10.1.2.3";
  return "203.0.113.10";
};

describe("assertRequestAllowed", () => {
  it("allows an https request on the saved base host", async () => {
    await expect(
      assertRequestAllowed({
        requestUrl: "https://desk.example.com/api/tickets/1",
        baseUrl: "https://desk.example.com/api",
        allowPrivateNetwork: false,
        resolve,
      }),
    ).resolves.toBeUndefined();
  });

  it("refuses a host other than the saved base url", async () => {
    await expect(
      assertRequestAllowed({
        requestUrl: "https://other.example/api",
        baseUrl: "https://desk.example.com/api",
        allowPrivateNetwork: false,
        resolve,
      }),
    ).rejects.toBeInstanceOf(RequestBlockedError);
  });

  it("always refuses cloud metadata, even when private networks are allowed", async () => {
    await expect(
      assertRequestAllowed({
        requestUrl: "http://169.254.169.254/latest/meta-data",
        baseUrl: "http://169.254.169.254",
        allowPrivateNetwork: true,
        resolve,
      }),
    ).rejects.toBeInstanceOf(RequestBlockedError);

    await expect(
      assertRequestAllowed({
        requestUrl: "https://evil.example/secret",
        baseUrl: "https://evil.example",
        allowPrivateNetwork: true,
        resolve,
      }),
    ).rejects.toBeInstanceOf(RequestBlockedError);
  });

  it("refuses private addresses unless the integration opts in", async () => {
    await expect(
      assertRequestAllowed({
        requestUrl: "https://intranet.example/v1",
        baseUrl: "https://intranet.example/v1",
        allowPrivateNetwork: false,
        resolve,
      }),
    ).rejects.toBeInstanceOf(RequestBlockedError);

    await expect(
      assertRequestAllowed({
        requestUrl: "https://intranet.example/v1/lamps",
        baseUrl: "https://intranet.example/v1",
        allowPrivateNetwork: true,
        resolve,
      }),
    ).resolves.toBeUndefined();
  });
});
