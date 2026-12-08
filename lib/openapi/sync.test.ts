import { describe, expect, it } from "vitest";
import type { ParsedOperation } from "./parse";
import { planSpecSync } from "./sync";

function op(operationId: string, path = `/${operationId}`): ParsedOperation {
  return { operationId, method: "GET", path, summary: "", parameters: [], requestBodySchema: null };
}

describe("planSpecSync", () => {
  it("updates matches, inserts new actions, and removes unused ones", () => {
    const plan = planSpecSync(
      [
        { id: "a", operationId: "listTickets", inUse: true },
        { id: "b", operationId: "oldUnused", inUse: false },
        { id: "c", operationId: "oldUsed", inUse: true },
      ],
      [op("listTickets", "/v2/tickets"), op("createTicket")],
    );
    expect(plan.update).toEqual([{ id: "a", operation: op("listTickets", "/v2/tickets") }]);
    expect(plan.insert.map((item) => item.operationId)).toEqual(["createTicket"]);
    expect(plan.remove).toEqual(["b"]);
    expect(plan.kept).toEqual(["oldUsed"]);
  });
});
