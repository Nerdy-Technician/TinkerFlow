import { describe, expect, it } from "vitest";
import { followingPage, nextPageUrl, pageItems } from "./page";

describe("pagination", () => {
  it("reads a Link header and a next field", () => {
    const current = new URL("https://rmm.example/agents?page=1");
    expect(nextPageUrl({}, '<https://rmm.example/agents?page=2>; rel="next"', current)).toBe("https://rmm.example/agents?page=2");
    expect(nextPageUrl({ next: "/agents?page=3" }, null, current)).toBe("https://rmm.example/agents?page=3");
  });

  it("steps page, offset, and cursor queries until a short page", () => {
    const current = new URL("https://tv.example/api/v3/queue?pageSize=2");
    const full = [{ id: 1 }, { id: 2 }];
    expect(followingPage(full, null, current, { style: "page", size: 2 })).toBe("https://tv.example/api/v3/queue?pageSize=2&page=2");
    expect(followingPage([{ id: 3 }], null, current, { style: "page", size: 2 })).toBeNull();
    expect(followingPage(full, null, new URL("https://rmm.example/agents"), { style: "offset", size: 2 })).toBe("https://rmm.example/agents?offset=2&limit=2");
    expect(followingPage({ records: full, nextCursor: "abc" }, null, new URL("https://psa.example/tickets"), { style: "cursor", size: 2 })).toBe("https://psa.example/tickets?cursor=abc");
  });

  it("collects the longest array in a list payload", () => {
    expect(pageItems({ count: 2, agents: [{ id: 1 }, { id: 2 }] })).toEqual([{ id: 1 }, { id: 2 }]);
  });
});
