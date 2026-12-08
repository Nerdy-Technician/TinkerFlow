import { conditionOperators } from "../runner/condition";
import { edgeOutcomes, type EdgeDraft } from "./types";

export function linearEdges(stepKeys: string[]): EdgeDraft[] {
  return stepKeys.map((key, index) => ({ from: index === 0 ? "trigger" : stepKeys[index - 1]!, to: key, on: "success" as const }));
}

export function validateEdges(edges: EdgeDraft[], stepKeys: Set<string>): string | null {
  const seen = new Set<string>();
  for (const edge of edges) {
    if (edge.from !== "trigger" && !stepKeys.has(edge.from)) return `A link starts at a missing step (${edge.from}).`;
    if (!stepKeys.has(edge.to)) return `A link points at a missing step (${edge.to}).`;
    if (edge.from === edge.to) return `Step ${edge.to} cannot link to itself.`;
    if (!edgeOutcomes.includes(edge.on)) return `Link ${edge.from} to ${edge.to} needs success, failure, or always.`;
    if (edge.condition && edge.condition.left?.trim() && !conditionOperators.includes(edge.condition.op)) {
      return `Link ${edge.from} to ${edge.to} has an unknown comparison.`;
    }
    const id = `${edge.from}>${edge.to}>${edge.on}>${edge.port ?? ""}`;
    if (seen.has(id)) return `Link ${edge.from} to ${edge.to} is there twice.`;
    seen.add(id);
  }
  return null;
}

export function renameInEdges(edges: EdgeDraft[], from: string, to: string): EdgeDraft[] {
  return edges.map((edge) => ({
    ...edge,
    from: edge.from === from ? to : edge.from,
    to: edge.to === from ? to : edge.to,
  }));
}
