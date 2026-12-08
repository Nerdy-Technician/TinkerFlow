import { describe, expect, it } from "vitest";
import { acceptDescriptions, BadAnswerError, batches, describeInBatches, describePrompt } from "./describe";

const ops = [
  { id: "1", operationId: "get_api_v3_series", method: "GET", path: "/api/v3/series", summary: "", parameters: [{ name: "tvdbId", in: "query" }] },
  { id: "2", operationId: "post_api_v3_command", method: "POST", path: "/api/v3/command", summary: "Run a command", parameters: [] },
];

describe("describePrompt", () => {
  it("lists every operation with its method, path, summary and parameter names", () => {
    const prompt = describePrompt("Sonarr", ops);
    expect(prompt).toContain("Sonarr");
    expect(prompt).toContain("1 | GET /api/v3/series | params: tvdbId");
    expect(prompt).toContain("2 | POST /api/v3/command | Run a command");
  });
});

describe("acceptDescriptions", () => {
  it("keeps answers for known ids and trims them", () => {
    const out = acceptDescriptions(
      { actions: [{ id: "1", label: "  List series  ", description: "Every series in the library." }, { id: "9", label: "Ghost", description: "" }] },
      ["1", "2"],
    );
    expect(out.labels).toEqual({ "1": { label: "List series", description: "Every series in the library." } });
    expect(out.skipped).toBe(1);
  });

  it("drops empty labels and caps long ones", () => {
    const out = acceptDescriptions({ actions: [{ id: "1", label: "", description: "x" }, { id: "2", label: "a".repeat(200), description: "b".repeat(500) }] }, ["1", "2"]);
    expect(out.labels["1"]).toBeUndefined();
    expect(out.labels["2"]?.label.length).toBe(60);
    expect(out.labels["2"]?.description.length).toBe(240);
  });

  it("survives a missing answer", () => {
    expect(acceptDescriptions(null, ["1"])).toEqual({ labels: {}, skipped: 0 });
  });
});

describe("batches", () => {
  it("splits into groups of 50, up to 200", () => {
    const many = Array.from({ length: 230 }, (_, index) => index);
    expect(batches(many).map((group) => group.length)).toEqual([50, 50, 50, 50]);
  });
});

describe("describeInBatches", () => {
  const pending = Array.from({ length: 60 }, (_, index) => ({ id: String(index), operationId: `op${index}`, method: "GET", path: `/p${index}`, summary: "", parameters: [] }));

  it("keeps earlier batches when a later answer can't be read", async () => {
    const saved: string[] = [];
    let call = 0;
    const result = await describeInBatches(
      pending,
      async (batch) => {
        call += 1;
        if (call === 2) throw new BadAnswerError("truncated");
        return { refused: false, answer: { actions: batch.map((item) => ({ id: item.id, label: `Label ${item.id}`, description: "" })) } };
      },
      async (id) => {
        saved.push(id);
      },
    );
    expect(result).toEqual({ named: 50, skipped: 10, refused: 0 });
    expect(saved).toHaveLength(50);
  });

  it("counts refused batches", async () => {
    const result = await describeInBatches(pending.slice(0, 5), async () => ({ refused: true, answer: null }), async () => {});
    expect(result).toEqual({ named: 0, skipped: 0, refused: 5 });
  });
});
