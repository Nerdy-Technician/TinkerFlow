import { describe, expect, it } from "vitest";
import { gravatarUrl, httpsPicture, inspectAvatar, profileImage } from "./avatar";

describe("profile pictures", () => {
  it("prefers an https identity-provider picture, then an upload, then gravatar", () => {
    expect(profileImage({ id: "u1", email: "Ada@Example.com", avatarUrl: "https://idp.example/a.png", hasUpload: true })).toBe("https://idp.example/a.png");
    expect(profileImage({ id: "u1", email: "ada@example.com", hasUpload: true })).toBe("/api/users/u1/avatar");
    expect(profileImage({ id: "u1", email: "ada@example.com" })).toBe(gravatarUrl("ada@example.com"));
    expect(httpsPicture("http://idp.example/a.png")).toBeNull();
    expect(httpsPicture("https://user:pass@idp.example/a.png")).toBeNull();
  });

  it("accepts a png and rejects other bytes", () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    expect(inspectAvatar(png)).toBe("image/png");
    expect(() => inspectAvatar(Buffer.from("<svg></svg>"))).toThrow(/PNG/);
  });
});
